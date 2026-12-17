import { beforeEach, describe, expect, it } from 'vitest';

import { CHECK_ITEMS, type ActionResult } from '@/features/trips/schema';
import type { DriverSnapshot } from '@/features/trips/types';

import {
  effectiveTrip,
  pruneSynced,
  runSync,
  SYNCED_RETENTION_MS,
  type OutboxItem,
  type OutboxPatch,
  type OutboxStore,
  type Senders,
} from './outbox-core';

/**
 * Change 005-driver-trips-offline / T5. Spec AC-8, AC-9, FR-10, FR-11, EC-1,
 * EC-3. Design D4: the core runs against an in-memory store, no IndexedDB.
 */

const SERVER_TRIP = '60000000-0000-4000-8000-000000000001';
const LOCAL_TRIP = '60000000-0000-4000-8000-000000000002';
const VEHICLE_A = '10000000-0000-4000-8000-00000000a001';
const VEHICLE_B = '10000000-0000-4000-8000-00000000a002';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

let seq = 0;
const nextId = () => `90000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

function startItem(tripId: string, createdAt: number, extra: Partial<OutboxItem> = {}): OutboxItem {
  return {
    id: nextId(),
    kind: 'start',
    tripId,
    createdAt,
    state: 'pending',
    attempts: 0,
    ownerId: 'driver-a',
    payload: {
      id: tripId,
      vehicle_id: VEHICLE_B,
      start_at: '2026-12-15T07:30:00.000Z',
      start_odometer_km: 500000,
      start_fuel_level: 300,
      tank_capacity_l: 400,
      checks: CHECK_ITEMS.map((item) => ({ item, result: 'ok' as const, comment: undefined })),
    },
    ...extra,
  } as OutboxItem;
}

function refuelItem(tripId: string, createdAt: number): OutboxItem {
  return {
    id: nextId(),
    kind: 'refuel',
    tripId,
    createdAt,
    state: 'pending',
    attempts: 0,
    ownerId: 'driver-a',
    payload: {
      id: nextId(),
      trip_id: tripId,
      at: '2026-12-15T10:00:00.000Z',
      odometer_km: 500200,
      litres: 200,
      cost: undefined,
      location_text: undefined,
    },
  };
}

function issueItem(tripId: string, createdAt: number): OutboxItem {
  return {
    id: nextId(),
    kind: 'issue',
    tripId,
    createdAt,
    state: 'pending',
    attempts: 0,
    ownerId: 'driver-a',
    label: 'Major · Brakes',
    payload: {
      id: nextId(),
      trip_id: tripId,
      reported_at: '2026-12-15T11:00:00.000Z',
      category: 'brakes',
      severity: 'major',
      description: 'Brakes pull to the left',
      location_text: undefined,
      odometer_km: 500300,
      fixed_by_driver: false,
      driver_fix_notes: undefined,
      driver_cost: undefined,
    },
  };
}

function endItem(tripId: string, createdAt: number, extra: Partial<OutboxItem> = {}): OutboxItem {
  return {
    id: nextId(),
    kind: 'end',
    tripId,
    createdAt,
    state: 'pending',
    attempts: 0,
    ownerId: 'driver-a',
    payload: {
      trip_id: tripId,
      end_at: '2026-12-15T18:00:00.000Z',
      end_odometer_km: 500450,
      end_fuel_level: 100,
      remarks: undefined,
    },
    ...extra,
  } as OutboxItem;
}

function snapshot(open: boolean, extra: Partial<DriverSnapshot> = {}): DriverSnapshot {
  return {
    driverId: 'driver-a',
    openTrip: open
      ? {
          id: SERVER_TRIP,
          vehicle_id: VEHICLE_A,
          registration_no: 'AB123CD',
          start_at: '2026-12-14T06:00:00.000Z',
          start_odometer_km: 412000,
        }
      : null,
    openTripWarnings: [],
    options: [
      {
        vehicle_id: VEHICLE_B,
        registration_no: 'EF456GH',
        make: 'Iveco',
        model: 'S-Way',
        current_odometer_km: 500000,
        tank_capacity_l: 400,
        warnings: [],
      },
    ],
    history: [],
    issues: [],
    ...extra,
  };
}

/** The in-memory OutboxStore of design D4. */
class MemoryStore implements OutboxStore {
  readonly items = new Map<string, OutboxItem>();

  constructor(items: OutboxItem[]) {
    for (const i of items) this.items.set(i.id, { ...i });
  }

  async listUnsynced(): Promise<OutboxItem[]> {
    return [...this.items.values()]
      .filter((i) => i.state !== 'synced')
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  async get(id: string): Promise<OutboxItem | undefined> {
    return this.items.get(id);
  }

  async update(id: string, patch: OutboxPatch): Promise<void> {
    const item = this.items.get(id);
    if (item !== undefined) this.items.set(id, { ...item, ...patch });
  }

  state(item: OutboxItem): Pick<OutboxItem, 'state' | 'attempts' | 'error'> {
    const { state, attempts, error } = this.items.get(item.id) ?? item;
    return { state, attempts, error };
  }
}

/** Senders that answer from a script keyed by trip id + kind, and log the order. */
function scriptedSenders(answer: (kind: string, tripId: string) => ActionResult | 'throw') {
  const sent: string[] = [];
  const reply = async (kind: string, tripId: string): Promise<ActionResult> => {
    sent.push(`${kind}:${tripId}`);
    const a = answer(kind, tripId);
    if (a === 'throw') throw new TypeError('Failed to fetch');
    return a;
  };
  const senders: Senders = {
    start: (p) => reply('start', p.id),
    refuel: (p) => reply('refuel', p.trip_id),
    end: (p) => reply('end', p.trip_id),
    issue: (p) => reply('issue', p.trip_id),
  };
  return { senders, sent };
}

beforeEach(() => {
  seq = 0;
});

// ---------------------------------------------------------------------------
// AC-8 effectiveTrip
// ---------------------------------------------------------------------------

describe('effectiveTrip (AC-8)', () => {
  it('server open, no queue → the server trip', () => {
    expect(effectiveTrip(snapshot(true), [])).toEqual({
      tripId: SERVER_TRIP,
      vehicleId: VEHICLE_A,
      registrationNo: 'AB123CD',
      startAt: '2026-12-14T06:00:00.000Z',
      startOdometerKm: 412000,
      localOnly: false,
    });
  });

  it('server open with an end queued → none', () => {
    expect(effectiveTrip(snapshot(true), [endItem(SERVER_TRIP, 1)])).toBeNull();
  });

  it('no server trip with a start queued → the queued trip', () => {
    expect(effectiveTrip(snapshot(false), [startItem(LOCAL_TRIP, 1)])).toEqual({
      tripId: LOCAL_TRIP,
      vehicleId: VEHICLE_B,
      registrationNo: 'EF456GH',
      startAt: '2026-12-15T07:30:00.000Z',
      startOdometerKm: 500000,
      localOnly: true,
    });
  });

  it('a start and an end both queued → none', () => {
    expect(
      effectiveTrip(snapshot(false), [startItem(LOCAL_TRIP, 1), endItem(LOCAL_TRIP, 2)])
    ).toBeNull();
  });
});

describe('effectiveTrip, further cases', () => {
  it('no snapshot and no queue → none', () => {
    expect(effectiveTrip(null, [])).toBeNull();
  });

  it('server trip ended offline, then a new start queued → the new trip', () => {
    const items = [endItem(SERVER_TRIP, 1), startItem(LOCAL_TRIP, 2)];
    expect(effectiveTrip(snapshot(true), items)?.tripId).toBe(LOCAL_TRIP);
  });

  it('a synced start with a stale snapshot is still open, and not local-only (EC-3)', () => {
    const t = effectiveTrip(snapshot(false), [startItem(LOCAL_TRIP, 1, { state: 'synced' })]);
    expect(t?.tripId).toBe(LOCAL_TRIP);
    expect(t?.localOnly).toBe(false);
  });

  it('a synced end with a stale snapshot still closes the server trip', () => {
    expect(effectiveTrip(snapshot(true), [endItem(SERVER_TRIP, 1, { state: 'synced' })])).toBeNull();
  });

  it('a failed start stays open until removed, so no second start can queue (EC-1)', () => {
    const t = effectiveTrip(snapshot(false), [
      startItem(LOCAL_TRIP, 1, { state: 'failed', error: 'vehicleUnavailable' }),
    ]);
    expect(t?.tripId).toBe(LOCAL_TRIP);
  });

  it('a start whose trip the history shows closed is not open', () => {
    const snap = snapshot(false, {
      history: [
        {
          trip_id: LOCAL_TRIP,
          registration_no: 'EF456GH',
          start_at: '2026-12-15T07:30:00.000Z',
          end_at: '2026-12-15T09:00:00.000Z',
          status: 'closed',
          distance_km: 10,
          litres_refuelled: 0,
          litres_per_100km: 0,
        },
      ],
    });
    expect(effectiveTrip(snap, [startItem(LOCAL_TRIP, 1, { state: 'synced' })])).toBeNull();
  });

  it('uses the item label when the snapshot no longer offers the vehicle', () => {
    const snap = snapshot(false, { options: [] });
    const t = effectiveTrip(snap, [startItem(LOCAL_TRIP, 1, { label: 'EF456GH' })]);
    expect(t?.registrationNo).toBe('EF456GH');
  });
});

// ---------------------------------------------------------------------------
// AC-9 runSync
// ---------------------------------------------------------------------------

describe('runSync (AC-9)', () => {
  it('three pending, the server refuses the second → synced, failed, pending', async () => {
    const items = [startItem(LOCAL_TRIP, 1), refuelItem(LOCAL_TRIP, 2), endItem(LOCAL_TRIP, 3)];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders((kind) =>
      kind === 'refuel' ? { ok: false, code: 'tripClosed' } : { ok: true }
    );

    expect(await runSync(store, senders)).toEqual({ synced: 1, stop: 'failed' });

    const [one, two, three] = items as [OutboxItem, OutboxItem, OutboxItem];
    expect(store.state(one).state).toBe('synced');
    expect(store.state(two)).toMatchObject({ state: 'failed', error: 'tripClosed' });
    expect(store.state(three).state).toBe('pending');
    expect(sent).toEqual([`start:${LOCAL_TRIP}`, `refuel:${LOCAL_TRIP}`]);
  });

  it('a network error on item 1 → item 1 pending with attempts = 1; items 2 and 3 untouched', async () => {
    const items = [startItem(LOCAL_TRIP, 1), refuelItem(LOCAL_TRIP, 2), endItem(LOCAL_TRIP, 3)];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders(() => 'throw');

    expect(await runSync(store, senders)).toEqual({ synced: 0, stop: 'offline' });

    const [one, two, three] = items as [OutboxItem, OutboxItem, OutboxItem];
    expect(store.state(one)).toEqual({ state: 'pending', attempts: 1, error: undefined });
    expect(store.items.get(two.id)).toEqual(two);
    expect(store.items.get(three.id)).toEqual(three);
    expect(sent).toHaveLength(1);
  });
});

describe('runSync, further cases', () => {
  it('sends everything oldest first and stops when done', async () => {
    const items = [endItem(LOCAL_TRIP, 3), startItem(LOCAL_TRIP, 1), refuelItem(LOCAL_TRIP, 2)];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders(() => ({ ok: true }));

    expect(await runSync(store, senders)).toEqual({ synced: 3, stop: 'done' });
    expect(sent).toEqual([`start:${LOCAL_TRIP}`, `refuel:${LOCAL_TRIP}`, `end:${LOCAL_TRIP}`]);
  });

  it('a failed item from an earlier run blocks the queue behind it (FR-10)', async () => {
    const items = [
      startItem(LOCAL_TRIP, 1, { state: 'failed', error: 'vehicleUnavailable' }),
      refuelItem(LOCAL_TRIP, 2),
    ];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders(() => ({ ok: true }));

    expect(await runSync(store, senders)).toEqual({ synced: 0, stop: 'blocked' });
    expect(sent).toEqual([]);
  });

  it('resends an item left in `sending` by a closed tab (EC-4)', async () => {
    const items = [startItem(LOCAL_TRIP, 1, { state: 'sending' })];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders(() => ({ ok: true }));

    expect(await runSync(store, senders)).toEqual({ synced: 1, stop: 'done' });
    expect(sent).toHaveLength(1);
  });

  it('concurrent calls share one run, so nothing is sent twice', async () => {
    const items = [startItem(LOCAL_TRIP, 1), refuelItem(LOCAL_TRIP, 2)];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders(() => ({ ok: true }));

    const [a, b] = await Promise.all([runSync(store, senders), runSync(store, senders)]);
    expect(a).toEqual(b);
    expect(sent).toHaveLength(2);

    // The run is released afterwards: a later call starts a new one.
    expect(await runSync(store, senders)).toEqual({ synced: 0, stop: 'done' });
  });

  it('clears an old error when a retried item syncs', async () => {
    const items = [startItem(LOCAL_TRIP, 1, { state: 'pending', error: 'unexpected' })];
    const store = new MemoryStore(items);
    const { senders } = scriptedSenders(() => ({ ok: true }));

    await runSync(store, senders);
    expect(store.state(items[0] as OutboxItem)).toEqual({
      state: 'synced',
      attempts: 0,
      error: undefined,
    });
  });
});

// ---------------------------------------------------------------------------
// FR-9 pruning
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Change 006, AC-11 and EC-1: kind `issue`
// ---------------------------------------------------------------------------

describe('kind issue (change 006, AC-11)', () => {
  it('is sent through senders.issue, after the start of its trip', async () => {
    const items = [startItem(LOCAL_TRIP, 1), issueItem(LOCAL_TRIP, 2)];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders(() => ({ ok: true }));

    expect(await runSync(store, senders)).toEqual({ synced: 2, stop: 'done' });
    expect(sent).toEqual([`start:${LOCAL_TRIP}`, `issue:${LOCAL_TRIP}`]);
  });

  it('waits behind a queued start that the server refuses (EC-1)', async () => {
    const items = [startItem(LOCAL_TRIP, 1), issueItem(LOCAL_TRIP, 2)];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders((kind) =>
      kind === 'start' ? { ok: false, code: 'vehicleUnavailable' } : { ok: true }
    );

    expect(await runSync(store, senders)).toEqual({ synced: 0, stop: 'failed' });

    const [start, issue] = items as [OutboxItem, OutboxItem];
    expect(store.state(start)).toMatchObject({ state: 'failed', error: 'vehicleUnavailable' });
    expect(store.state(issue).state).toBe('pending');
    expect(sent).toEqual([`start:${LOCAL_TRIP}`]);
  });

  it('a refused issue blocks the end queued behind it', async () => {
    const items = [issueItem(SERVER_TRIP, 1), endItem(SERVER_TRIP, 2)];
    const store = new MemoryStore(items);
    const { senders, sent } = scriptedSenders((kind) =>
      kind === 'issue' ? { ok: false, code: 'tripClosed' } : { ok: true }
    );

    expect(await runSync(store, senders)).toEqual({ synced: 0, stop: 'failed' });
    expect(sent).toEqual([`issue:${SERVER_TRIP}`]);
  });

  it('effectiveTrip ignores issue items, whatever their state', () => {
    const issues = [
      issueItem(SERVER_TRIP, 1),
      { ...issueItem(LOCAL_TRIP, 2), state: 'failed' as const },
      { ...issueItem(LOCAL_TRIP, 3), state: 'synced' as const },
    ];

    expect(effectiveTrip(snapshot(true), issues)).toEqual(effectiveTrip(snapshot(true), []));
    expect(effectiveTrip(snapshot(false), issues)).toBeNull();

    const withStart = [startItem(LOCAL_TRIP, 0), ...issues];
    expect(effectiveTrip(snapshot(false), withStart)).toEqual(
      effectiveTrip(snapshot(false), [startItem(LOCAL_TRIP, 0)])
    );
  });
});

describe('pruneSynced (FR-9)', () => {
  it('returns only synced items older than 7 days', () => {
    const now = 1_000 * SYNCED_RETENTION_MS;
    const old = now - SYNCED_RETENTION_MS - 1;
    const items = [
      startItem(LOCAL_TRIP, old, { state: 'synced' }),
      refuelItem(LOCAL_TRIP, old),
      endItem(LOCAL_TRIP, old, { state: 'failed', error: 'notFound' }),
      endItem(SERVER_TRIP, now - 1000, { state: 'synced' }),
    ];
    expect(pruneSynced(items, now)).toEqual([items[0]?.id]);
  });
});
