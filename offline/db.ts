import Dexie, { type EntityTable } from 'dexie';

import type { DriverSnapshot } from '@/features/trips/types';

import {
  pruneSynced,
  type OutboxDraft,
  type OutboxItem,
  type OutboxPatch,
  type OutboxStore,
} from './outbox-core';

/**
 * The driver app's IndexedDB: the outbox and the last server snapshot.
 *
 * Change 005-driver-trips-offline / T5. Spec FR-9, FR-18, EC-3, NFR-3.
 * Design D4: this is the thin Dexie adapter; the rules are in outbox-core.ts.
 *
 * Browser only. The database is opened lazily on first use, so importing this
 * module during server rendering touches nothing.
 */

const SNAPSHOT_KEY = 'driver';

interface SnapshotRow {
  key: typeof SNAPSHOT_KEY;
  snapshot: DriverSnapshot;
  /** ms since epoch, when the server produced it. */
  savedAt: number;
}

type FleetDriverDb = Dexie & {
  outbox: EntityTable<OutboxItem, 'id'>;
  snapshot: EntityTable<SnapshotRow, 'key'>;
};

let instance: FleetDriverDb | null = null;

function database(): FleetDriverDb {
  if (instance === null) {
    const db = new Dexie('fleet-driver') as FleetDriverDb;
    db.version(1).stores({
      outbox: 'id, createdAt, state',
      snapshot: 'key',
    });
    instance = db;
  }
  return instance;
}

// ---------------------------------------------------------------------------
// Outbox
// ---------------------------------------------------------------------------

/** The store for one driver: other drivers' items are never listed or sent. */
export function dexieStoreFor(ownerId: string): OutboxStore {
  return {
    async listUnsynced() {
      return database()
        .outbox.orderBy('createdAt')
        .filter((i) => i.ownerId === ownerId && i.state !== 'synced')
        .toArray();
    },
    async get(id) {
      return database().outbox.get(id);
    },
    async update(id, patch: OutboxPatch) {
      // Dexie deletes a property set to undefined, which is how `error` clears.
      await database().outbox.update(id, patch);
    },
  };
}

/** One driver's items, oldest first, for the outbox screen and effectiveTrip. */
export function allItemsFor(ownerId: string): Promise<OutboxItem[]> {
  return database()
    .outbox.orderBy('createdAt')
    .filter((i) => i.ownerId === ownerId)
    .toArray();
}

/**
 * Save a new item as `pending`. createdAt is kept strictly increasing, so two
 * saves in the same millisecond still sync in the order they were made.
 */
export async function addItem(draft: OutboxDraft, ownerId: string): Promise<OutboxItem> {
  const db = database();
  return db.transaction('rw', db.outbox, async () => {
    const last = await db.outbox.orderBy('createdAt').last();
    const item: OutboxItem = {
      ...draft,
      ownerId,
      id: crypto.randomUUID(),
      createdAt: Math.max(Date.now(), (last?.createdAt ?? 0) + 1),
      state: 'pending',
      attempts: 0,
    };
    await db.outbox.add(item);
    return item;
  });
}

/** Retry: a failed item goes back to pending (FR-10). */
export async function retryItem(id: string): Promise<void> {
  const db = database();
  await db.transaction('rw', db.outbox, async () => {
    const item = await db.outbox.get(id);
    if (item?.state === 'failed') await db.outbox.update(id, { state: 'pending', error: undefined });
  });
}

/**
 * Remove a failed item from the phone (FR-10). Only failed items: anything
 * else is either on its way or already on the server.
 */
export async function removeFailedItem(id: string): Promise<boolean> {
  const db = database();
  return db.transaction('rw', db.outbox, async () => {
    const item = await db.outbox.get(id);
    if (item?.state !== 'failed') return false;
    await db.outbox.delete(id);
    return true;
  });
}

/** Delete synced items older than 7 days (FR-9). */
export async function pruneOldItems(now: number): Promise<number> {
  const db = database();
  return db.transaction('rw', db.outbox, async () => {
    const synced = await db.outbox.where('state').equals('synced').toArray();
    const ids = pruneSynced(synced, now);
    await db.outbox.bulkDelete(ids);
    return ids.length;
  });
}

// ---------------------------------------------------------------------------
// Snapshot (FR-18)
// ---------------------------------------------------------------------------

export async function saveSnapshot(snapshot: DriverSnapshot, savedAt: number): Promise<void> {
  await database().snapshot.put({ key: SNAPSHOT_KEY, snapshot, savedAt });
}

export async function loadSnapshot(): Promise<{ snapshot: DriverSnapshot; savedAt: number } | null> {
  const row = await database().snapshot.get(SNAPSHOT_KEY);
  if (row === undefined) return null;
  // A snapshot stored before change 006 has no `issues`: read it as none.
  const stored: Omit<DriverSnapshot, 'issues'> & Partial<Pick<DriverSnapshot, 'issues'>> = row.snapshot;
  return { snapshot: { ...stored, issues: stored.issues ?? [] }, savedAt: row.savedAt };
}

/**
 * Forget the stored snapshot (sign-out on a shared phone). The outbox is left
 * alone on purpose: unsent items are the driver's work and must not be lost.
 */
export async function clearSnapshot(): Promise<void> {
  await database().snapshot.delete(SNAPSHOT_KEY);
}
