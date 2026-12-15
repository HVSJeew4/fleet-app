'use client';

import { liveQuery } from 'dexie';
import { useCallback, useEffect, useState } from 'react';

import { reportIssue } from '@/features/issues/driver-actions';
import { logRefuel } from '@/features/refuels/actions';
import { endTrip, startTrip } from '@/features/trips/actions';

import { addItem, allItemsFor, dexieStoreFor, pruneOldItems, removeFailedItem, retryItem } from './db';
import {
  runSync,
  type OutboxDraft,
  type OutboxItem,
  type Senders,
  type SyncOutcome,
} from './outbox-core';

/**
 * The outbox as React state, with the sync triggers.
 *
 * Change 005-driver-trips-offline / T5. Spec FR-9, FR-10, FR-17, NFR-3.
 * Design D4.
 *
 * `items` is a live view of the Dexie table (null until the first read), so
 * every screen and the sync badge redraw as items move through
 * pending → sending → synced. dexie-react-hooks is not a dependency; the
 * liveQuery observable is subscribed by hand.
 *
 * Sync runs on mount (app open), on the browser `online` event, after every
 * save and on Retry (FR-10). Never in the background (ARCHITECTURE 17).
 */

const senders: Senders = {
  start: startTrip,
  refuel: logRefuel,
  end: endTrip,
  issue: reportIssue,
};

export interface UseOutbox {
  items: OutboxItem[] | null;
  enqueue: (draft: OutboxDraft) => Promise<OutboxItem>;
  retry: (id: string) => Promise<void>;
  remove: (id: string) => Promise<boolean>;
  syncNow: () => Promise<SyncOutcome | null>;
}

/**
 * `ownerId` is the signed-in driver (from the snapshot). Null until it is
 * known: then nothing is listed and nothing is sent.
 */
export function useOutbox(ownerId: string | null): UseOutbox {
  const [items, setItems] = useState<OutboxItem[] | null>(null);

  useEffect(() => {
    if (ownerId === null) return;
    const subscription = liveQuery(() => allItemsFor(ownerId)).subscribe({
      next: setItems,
      // IndexedDB unavailable (private mode, quota): show an empty outbox
      // rather than a spinner forever. Saving will surface the error.
      error: () => setItems([]),
    });
    return () => subscription.unsubscribe();
  }, [ownerId]);

  // A failed run (IndexedDB error) resolves to null; the next trigger retries.
  const syncNow = useCallback(
    async (): Promise<SyncOutcome | null> =>
      ownerId === null
        ? null
        : runSync(dexieStoreFor(ownerId), senders).catch((): SyncOutcome | null => null),
    [ownerId]
  );

  useEffect(() => {
    void pruneOldItems(Date.now())
      .catch(() => 0)
      .then(() => syncNow());

    const onOnline = () => {
      void syncNow();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncNow]);

  const enqueue = useCallback(
    async (draft: OutboxDraft) => {
      if (ownerId === null) throw new Error('No signed-in driver to own this item');
      const item = await addItem(draft, ownerId);
      void syncNow();
      return item;
    },
    [ownerId, syncNow]
  );

  const retry = useCallback(
    async (id: string) => {
      await retryItem(id);
      void syncNow();
    },
    [syncNow]
  );

  const remove = useCallback((id: string) => removeFailedItem(id), []);

  return { items, enqueue, retry, remove, syncNow };
}
