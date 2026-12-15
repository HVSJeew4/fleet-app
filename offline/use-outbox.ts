'use client';

import { liveQuery } from 'dexie';
import { useCallback, useEffect, useState } from 'react';

import { logRefuel } from '@/features/refuels/actions';
import { endTrip, startTrip } from '@/features/trips/actions';

import { addItem, allItems, dexieStore, pruneOldItems, removeFailedItem, retryItem } from './db';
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
};

export interface UseOutbox {
  items: OutboxItem[] | null;
  enqueue: (draft: OutboxDraft) => Promise<OutboxItem>;
  retry: (id: string) => Promise<void>;
  remove: (id: string) => Promise<boolean>;
  syncNow: () => Promise<SyncOutcome | null>;
}

export function useOutbox(): UseOutbox {
  const [items, setItems] = useState<OutboxItem[] | null>(null);

  useEffect(() => {
    const subscription = liveQuery(allItems).subscribe({
      next: setItems,
      // IndexedDB unavailable (private mode, quota): show an empty outbox
      // rather than a spinner forever. Saving will surface the error.
      error: () => setItems([]),
    });
    return () => subscription.unsubscribe();
  }, []);

  // A failed run (IndexedDB error) resolves to null; the next trigger retries.
  const syncNow = useCallback(
    () => runSync(dexieStore, senders).catch((): SyncOutcome | null => null),
    []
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
      const item = await addItem(draft);
      void syncNow();
      return item;
    },
    [syncNow]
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
