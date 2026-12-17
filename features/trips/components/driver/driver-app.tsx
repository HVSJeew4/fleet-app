'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { optionWarnings, type DriverSnapshot, type DriverWarning } from '@/features/trips/types';
import { strings } from '@/lib/strings';
import { loadSnapshot, saveSnapshot } from '@/offline/db';
import { effectiveTrip, type EffectiveTrip } from '@/offline/outbox-core';
import { useOutbox } from '@/offline/use-outbox';

import { EndTripScreen } from './end-trip-screen';
import { HistoryScreen } from './history-screen';
import { HomeScreen } from './home-screen';
import { OutboxScreen } from './outbox-screen';
import { RefuelScreen } from './refuel-screen';
import { ReportIssueScreen } from './report-issue-screen';
import type { Screen } from './shared';
import { StartTripScreen } from './start-trip-screen';
import { SyncBadge } from './sync-badge';

/**
 * The driver app: one client component, every screen inside it.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-11 … FR-18, EC-3. Design D3,
 * D8.
 *
 * D3: no route navigation between screens, so nothing needs the network to
 * move from Home to Start trip. The screen lives in React state and is
 * mirrored to `?s=` with history.pushState, so the phone's back button still
 * works (popstate reads it back).
 *
 * The screen is deliberately NOT read from useSearchParams after the first
 * render: that value belongs to the Next router, and a router.refresh() still
 * in flight when the signal drops leaves the router mid-transition, which
 * froze screen changes until the network came back (change 006, found by the
 * offline issue journey).
 *
 * D8: the server snapshot arrives as a prop and is stored in Dexie; when the
 * page was served from the worker cache with no snapshot, the stored one is
 * used. After a sync run that moved items to the server, the page is
 * refreshed (online only) so the snapshot catches up with the outbox.
 */

const SCREENS: readonly Screen[] = ['home', 'start', 'refuel', 'end', 'issue', 'history', 'outbox'];

function parseScreen(value: string | null): Screen {
  return SCREENS.find((s) => s === value) ?? 'home';
}

/** True when the current history entry is one this app pushed. */
function onPushedEntry(): boolean {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null && 'driverScreen' in state;
}

type Stored = { loaded: false } | { loaded: true; snapshot: DriverSnapshot | null };

export function DriverApp({ initialSnapshot }: { initialSnapshot: DriverSnapshot | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [requested, setRequested] = useState<Screen>(() => parseScreen(searchParams.get('s')));

  useEffect(() => {
    const onPop = () => {
      setRequested(parseScreen(new URLSearchParams(window.location.search).get('s')));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [stored, setStored] = useState<Stored>({ loaded: false });

  // D8: keep the server snapshot on the phone, or read the last one back.
  useEffect(() => {
    if (initialSnapshot !== null) {
      void saveSnapshot(initialSnapshot, Date.now()).catch(() => undefined);
      return;
    }
    let cancelled = false;
    loadSnapshot()
      .then((row) => {
        if (!cancelled) setStored({ loaded: true, snapshot: row?.snapshot ?? null });
      })
      .catch(() => {
        if (!cancelled) setStored({ loaded: true, snapshot: null });
      });
    return () => {
      cancelled = true;
    };
  }, [initialSnapshot]);

  const snapshot = initialSnapshot ?? (stored.loaded ? stored.snapshot : null);
  const snapshotReady = initialSnapshot !== null || stored.loaded;
  const { items, enqueue, retry, remove } = useOutbox(snapshot?.driverId ?? null);

  // Refresh the server snapshot once items reach the server. Only items that
  // turn `synced` while this page is open count, and only once each, so a
  // refresh (which syncs nothing) can never trigger another one.
  const seenSynced = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (items === null) return;
    const synced = items.filter((i) => i.state === 'synced').map((i) => i.id);
    const seen = seenSynced.current;
    if (seen === null) {
      seenSynced.current = new Set(synced);
      return;
    }
    const fresh = synced.filter((id) => !seen.has(id));
    if (fresh.length === 0) return;
    for (const id of fresh) seen.add(id);
    // Wait for the run to finish: the next emission without a `sending` item.
    if (items.some((i) => i.state === 'sending')) {
      for (const id of fresh) seen.delete(id);
      return;
    }
    if (navigator.onLine) router.refresh();
  }, [items, router]);

  const navigate = useCallback((screen: Screen) => {
    if (screen === 'home') {
      window.history.pushState({ driverScreen: screen }, '', window.location.pathname);
    } else {
      window.history.pushState({ driverScreen: screen }, '', `?s=${screen}`);
    }
    setRequested(screen);
  }, []);

  /**
   * Back, Cancel and "saved": step back to the screen this one was opened
   * from. A screen opened straight from the URL has nothing to go back to
   * inside the app, so it is replaced with Home instead of leaving the app.
   */
  const goBack = useCallback(() => {
    if (onPushedEntry()) {
      window.history.back();
    } else {
      window.history.replaceState({}, '', window.location.pathname);
      setRequested('home');
    }
  }, []);

  if (items === null || !snapshotReady) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{strings.driver.loading}</p>;
  }

  const trip = effectiveTrip(snapshot, items);
  const screen = resolveScreen(requested, trip);

  return (
    <div className="flex flex-col gap-4">
      <SyncBadge items={items} onOpen={() => (screen === 'outbox' ? undefined : navigate('outbox'))} />
      {screen === 'home' ? (
        <HomeScreen
          trip={trip}
          warnings={warningsFor(trip, snapshot)}
          snapshotMissing={snapshot === null}
          onNavigate={navigate}
        />
      ) : null}
      {screen === 'start' ? (
        <StartTripScreen options={snapshot?.options ?? []} enqueue={enqueue} onDone={goBack} />
      ) : null}
      {screen === 'refuel' && trip !== null ? (
        <RefuelScreen trip={trip} enqueue={enqueue} onDone={goBack} />
      ) : null}
      {screen === 'issue' && trip !== null ? (
        <ReportIssueScreen trip={trip} enqueue={enqueue} onDone={goBack} />
      ) : null}
      {screen === 'end' && trip !== null ? (
        <EndTripScreen trip={trip} enqueue={enqueue} onDone={goBack} />
      ) : null}
      {screen === 'history' ? (
        <HistoryScreen
          history={snapshot?.history ?? []}
          issues={snapshot?.issues ?? []}
          items={items}
          onBack={goBack}
        />
      ) : null}
      {screen === 'outbox' ? (
        <OutboxScreen items={items} retry={retry} remove={remove} onBack={goBack} />
      ) : null}
    </div>
  );
}

/**
 * A screen that makes no sense in the current state (Start with a trip open,
 * Refuel, Report issue or End without one, say from a stale URL) falls back to Home, the
 * same rule that disables those buttons there (FR-12).
 */
function resolveScreen(requested: Screen, trip: EffectiveTrip | null): Screen {
  if (requested === 'start' && trip !== null) return 'home';
  if ((requested === 'refuel' || requested === 'issue' || requested === 'end') && trip === null) {
    return 'home';
  }
  return requested;
}

/**
 * Warnings for the effective trip's vehicle: the server's open alerts when it
 * is the server's open trip, else the warnings the start option carried.
 */
function warningsFor(trip: EffectiveTrip | null, snapshot: DriverSnapshot | null): DriverWarning[] {
  if (trip === null || snapshot === null) return [];
  if (snapshot.openTrip?.id === trip.tripId) return snapshot.openTripWarnings;
  const option = snapshot.options.find((o) => o.vehicle_id === trip.vehicleId);
  return option === undefined ? [] : optionWarnings(option.warnings);
}
