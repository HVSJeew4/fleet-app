'use client';

import { Fuel, History, Inbox, LogIn, LogOut, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { DriverWarning } from '@/features/trips/types';
import { strings } from '@/lib/strings';
import type { EffectiveTrip } from '@/offline/outbox-core';

import { formatDateTime, formatKm, WarningList, type Screen } from './shared';

/**
 * Driver home: the trip in progress, its warnings and the four big actions.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-12, AC-14. Report issue is
 * live from change 006 (FR-7), like Refuel only with an effective open trip.
 *
 * Which buttons are live follows the effective trip (FR-11), not only the
 * server snapshot, so a trip started with no signal can be refuelled and
 * ended with no signal.
 */
export function HomeScreen({
  trip,
  warnings,
  snapshotMissing,
  onNavigate,
}: {
  trip: EffectiveTrip | null;
  warnings: readonly DriverWarning[];
  /** No server snapshot and none stored on the phone. */
  snapshotMissing: boolean;
  onNavigate: (screen: Screen) => void;
}) {
  const open = trip !== null;

  return (
    <div className="flex flex-col gap-5" data-testid="driver-home">
      {snapshotMissing ? (
        <p role="alert" className="rounded-xl border border-border bg-card p-4 text-sm">
          {strings.driver.noSnapshot}
        </p>
      ) : null}

      <section className="rounded-xl border border-border bg-card p-4" data-testid="driver-trip-card">
        <h1 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {strings.driver.currentVehicle}
        </h1>
        {trip === null ? (
          <p className="mt-1 text-base">{strings.driver.noOpenTrip}</p>
        ) : (
          <>
            <p className="mt-1 text-2xl font-semibold" data-testid="driver-trip-registration">
              {trip.registrationNo}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-muted-foreground">{strings.driver.startedAt}</dt>
                <dd className="font-medium">{formatDateTime(trip.startAt)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{strings.driver.startOdometer}</dt>
                <dd className="font-medium">
                  {formatKm(trip.startOdometerKm)} {strings.common.km}
                </dd>
              </div>
            </dl>
            {trip.localOnly ? (
              <p className="mt-3 rounded-md bg-status-upcoming-surface px-3 py-2 text-sm text-status-upcoming">
                {strings.driver.savedOnPhoneHint}
              </p>
            ) : null}
          </>
        )}
      </section>

      {open ? (
        <section
          aria-labelledby="warnings-heading"
          className="rounded-xl border border-border bg-card p-4"
        >
          <h2
            id="warnings-heading"
            className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground"
          >
            {strings.driver.warnings}
          </h2>
          <WarningList warnings={warnings} />
        </section>
      ) : null}

      <section className="grid grid-cols-2 gap-3">
        <BigAction
          label={strings.driver.startTrip}
          Icon={LogIn}
          disabled={open}
          testId="driver-action-start"
          onClick={() => onNavigate('start')}
        />
        <BigAction
          label={strings.driver.logRefuel}
          Icon={Fuel}
          disabled={!open}
          testId="driver-action-refuel"
          onClick={() => onNavigate('refuel')}
        />
        <BigAction
          label={strings.driver.reportIssue}
          Icon={TriangleAlert}
          disabled={!open}
          testId="driver-action-issue"
          onClick={() => onNavigate('issue')}
        />
        <BigAction
          label={strings.driver.endTrip}
          Icon={LogOut}
          disabled={!open}
          testId="driver-action-end"
          onClick={() => onNavigate('end')}
        />
      </section>

      <section className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-12"
          onClick={() => onNavigate('history')}
          data-testid="driver-action-history"
        >
          <History className="size-5" aria-hidden="true" />
          {strings.driver.myHistory}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-12"
          onClick={() => onNavigate('outbox')}
          data-testid="driver-action-outbox"
        >
          <Inbox className="size-5" aria-hidden="true" />
          {strings.driver.outbox}
        </Button>
      </section>
    </div>
  );
}

function BigAction({
  label,
  Icon,
  disabled,
  testId,
  onClick,
}: {
  label: string;
  Icon: typeof LogIn;
  disabled: boolean;
  testId: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant={disabled ? 'outline' : 'default'}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      className="flex h-auto min-h-24 flex-col gap-2 whitespace-normal rounded-xl p-4 text-base"
    >
      <Icon className="size-6" aria-hidden="true" />
      {label}
    </Button>
  );
}
