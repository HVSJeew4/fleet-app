import type { ReportIssueInput } from '@/features/issues/driver-schema';
import type { RefuelInput } from '@/features/refuels/schema';
import type {
  ActionErrorCode,
  ActionResult,
  EndTripInput,
  StartTripInput,
} from '@/features/trips/schema';
import type { DriverSnapshot } from '@/features/trips/types';

/**
 * The driver outbox: types, the sync loop and the effective-trip rule.
 *
 * Change 005-driver-trips-offline / T5. Spec FR-9, FR-10, FR-11, AC-8, AC-9,
 * EC-1, EC-3, EC-4. Design D4.
 *
 * Pure: no Dexie, no React, no server import. Storage comes in as an
 * OutboxStore and the server actions as Senders, so Vitest drives this with
 * an in-memory store in the node environment. offline/db.ts is the Dexie
 * implementation; offline/use-outbox.ts wires it to the screens.
 *
 * ARCHITECTURE 8: every driver form is saved first to the outbox with a
 * client UUID and timestamp; ARCHITECTURE 17: sync on app open and on
 * reconnect, not in the background.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type OutboxKind = 'start' | 'refuel' | 'end' | 'issue';
export type OutboxState = 'pending' | 'sending' | 'failed' | 'synced';

/** What each kind carries: the parsed form values, exactly as the action takes them. */
export interface OutboxPayloads {
  start: StartTripInput;
  refuel: RefuelInput;
  end: EndTripInput;
  /** Change 006, design D5. Like a refuel, it queues behind its trip's start. */
  issue: ReportIssueInput;
}

interface OutboxItemBase {
  /** Client UUID of the outbox item. */
  id: string;
  /**
   * The driver who saved it. Only that driver's session ever sends it: the
   * actions take driver_id from the session, so a shared phone would
   * otherwise file one driver's trip under the next driver's name.
   */
  ownerId: string;
  /** The trip the item belongs to: the new trip's id for a start. */
  tripId: string;
  /** ms since epoch; strictly increasing per phone, so it orders the queue. */
  createdAt: number;
  state: OutboxState;
  /** The server's refusal code, while the item is `failed`. */
  error?: ActionErrorCode;
  /** Sends that ended in a network error. */
  attempts: number;
  /**
   * Short text for the screens, e.g. the vehicle registration of a start.
   * Kept on the item because a fresh snapshot may no longer offer that
   * vehicle (EC-1: it was taken while the start waited).
   */
  label?: string;
}

export type OutboxItem = {
  [K in OutboxKind]: OutboxItemBase & { kind: K; payload: OutboxPayloads[K] };
}[OutboxKind];

/** A new item as a screen hands it over; the store adds id, time and state. */
export type OutboxDraft = {
  [K in OutboxKind]: { kind: K; tripId: string; payload: OutboxPayloads[K]; label?: string };
}[OutboxKind];

export type OutboxPatch =Partial<Pick<OutboxItemBase, 'state' | 'error' | 'attempts'>>;

export interface OutboxStore {
  /**
   * Every item that is not `synced`, oldest first. Failed items are included
   * on purpose: a failed item blocks everything behind it until the driver
   * retries or removes it (FR-10), on this run and on every later one.
   */
  listUnsynced(): Promise<OutboxItem[]>;
  get(id: string): Promise<OutboxItem | undefined>;
  update(id: string, patch: OutboxPatch): Promise<void>;
}

export type Senders = {
  [K in OutboxKind]: (payload: OutboxPayloads[K]) => Promise<ActionResult>;
};

// ---------------------------------------------------------------------------
// Sync (FR-10)
// ---------------------------------------------------------------------------

export type SyncStop =
  /** Nothing left to send. */
  | 'done'
  /** The server refused an item on this run. */
  | 'failed'
  /** An item failed on an earlier run and still blocks the queue. */
  | 'blocked'
  /** A send threw: no signal, or the server could not be reached. */
  | 'offline';

export interface SyncOutcome {
  synced: number;
  stop: SyncStop;
}

function send(item: OutboxItem, senders: Senders): Promise<ActionResult> {
  switch (item.kind) {
    case 'start':
      return senders.start(item.payload);
    case 'refuel':
      return senders.refuel(item.payload);
    case 'end':
      return senders.end(item.payload);
    case 'issue':
      return senders.issue(item.payload);
  }
}

async function drain(store: OutboxStore, senders: Senders): Promise<SyncOutcome> {
  let synced = 0;

  // Re-list on every step, so an item saved during a run is sent in the same
  // run, in order.
  for (;;) {
    const [next] = await store.listUnsynced();
    if (next === undefined) return { synced, stop: 'done' };
    if (next.state === 'failed') return { synced, stop: 'blocked' };

    // A `sending` item at the head was cut off by a closed tab or a reload.
    // It is resent: every action is idempotent by its client UUID (EC-4).
    await store.update(next.id, { state: 'sending' });

    let result: ActionResult;
    try {
      result = await send(next, senders);
    } catch {
      // No response at all. Back to pending; the next trigger tries again.
      await store.update(next.id, { state: 'pending', attempts: next.attempts + 1 });
      return { synced, stop: 'offline' };
    }

    if (result.ok) {
      await store.update(next.id, { state: 'synced', error: undefined });
      synced += 1;
      continue;
    }

    // Refused. Later items may depend on this one (a refuel on a trip whose
    // start was refused), so they stay pending behind it (EC-1).
    await store.update(next.id, { state: 'failed', error: result.code });
    return { synced, stop: 'failed' };
  }
}

let inFlight: Promise<SyncOutcome> | null = null;

/**
 * Send the queue, one item at a time, oldest first. Only one run happens at a
 * time: a call while a run is in flight joins that run.
 */
export function runSync(store: OutboxStore, senders: Senders): Promise<SyncOutcome> {
  if (inFlight === null) {
    inFlight = drain(store, senders).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

// ---------------------------------------------------------------------------
// Effective trip (FR-11)
// ---------------------------------------------------------------------------

export interface EffectiveTrip {
  tripId: string;
  vehicleId: string;
  registrationNo: string;
  startAt: string;
  startOdometerKm: number;
  /** True while the start has not reached the server. */
  localOnly: boolean;
}

/**
 * The trip the screens treat as open, from the last server snapshot plus the
 * outbox (FR-11):
 *
 * 1. the server's open trip, unless an `end` for it is in the outbox;
 * 2. otherwise the newest `start` in the outbox that has no `end`;
 * 3. otherwise none.
 *
 * Every item still on the phone counts, whatever its state:
 * - `synced` matters because the snapshot can be older than the sync (an
 *   offline reload reads the stored snapshot, EC-3). A synced end still
 *   closes the trip and a synced start still opens it until the snapshot
 *   catches up. Synced items are pruned after 7 days, long after a fresh
 *   snapshot has replaced them.
 * - `failed` counts too. A failed end keeps the trip ended, and a failed start
 *   keeps it open, so the driver cannot queue a second start or end behind a
 *   refused one. They Retry it, or Remove it to undo it (EC-1).
 *
 * One exception: a start whose trip the snapshot's history already shows as
 * closed (say, closed from the console) is not open, even with no end queued.
 *
 * The registration of a queued start is the item's label, else the matching
 * snapshot start option, else ''.
 */
export function effectiveTrip(
  snapshot: DriverSnapshot | null,
  items: readonly OutboxItem[]
): EffectiveTrip | null {
  const ended = new Set(items.filter((i) => i.kind === 'end').map((i) => i.tripId));

  const server = snapshot?.openTrip ?? null;
  if (server !== null && !ended.has(server.id)) {
    return {
      tripId: server.id,
      vehicleId: server.vehicle_id,
      registrationNo: server.registration_no,
      startAt: server.start_at,
      startOdometerKm: server.start_odometer_km,
      localOnly: false,
    };
  }

  const closedOnServer = new Set(
    (snapshot?.history ?? []).filter((h) => h.status === 'closed').map((h) => h.trip_id)
  );

  let newest: Extract<OutboxItem, { kind: 'start' }> | null = null;
  for (const item of items) {
    if (item.kind !== 'start') continue;
    if (ended.has(item.tripId) || closedOnServer.has(item.tripId)) continue;
    if (newest === null || item.createdAt > newest.createdAt) newest = item;
  }
  if (newest === null) return null;

  const p = newest.payload;
  const option = snapshot?.options.find((o) => o.vehicle_id === p.vehicle_id);
  return {
    tripId: newest.tripId,
    vehicleId: p.vehicle_id,
    registrationNo: newest.label ?? option?.registration_no ?? '',
    startAt: p.start_at,
    startOdometerKm: p.start_odometer_km,
    localOnly: newest.state !== 'synced',
  };
}

// ---------------------------------------------------------------------------
// Pruning (FR-9)
// ---------------------------------------------------------------------------

export const SYNCED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/** Ids of synced items created more than 7 days before `now` (ms). */
export function pruneSynced(items: readonly OutboxItem[], now: number): string[] {
  return items
    .filter((i) => i.state === 'synced' && now - i.createdAt > SYNCED_RETENTION_MS)
    .map((i) => i.id);
}
