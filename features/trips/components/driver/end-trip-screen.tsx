'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { endTripSchema, fieldErrorsFrom } from '@/features/trips/schema';
import { strings } from '@/lib/strings';
import type { EffectiveTrip, OutboxDraft } from '@/offline/outbox-core';

import { FieldError, formatKm, parseReading, ScreenHeader } from './shared';

/**
 * End the trip in progress.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-15, EC-2, EC-6.
 *
 * An end reading below the start is warned about and still saved: the
 * database flags it (FR-TRP-06, fn_guard_odometer). The screen does not
 * re-implement that rule; it only shows the arithmetic the driver is about
 * to commit.
 */
export function EndTripScreen({
  trip,
  enqueue,
  onDone,
}: {
  trip: EffectiveTrip;
  enqueue: (draft: OutboxDraft) => Promise<unknown>;
  onDone: () => void;
}) {
  const [odometer, setOdometer] = useState('');
  const [fuel, setFuel] = useState('');
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const endKm = parseReading(odometer);
  const hasEnd = endKm !== undefined && Number.isInteger(endKm);
  const distance = hasEnd ? endKm - trip.startOdometerKm : null;

  async function save() {
    if (saving) return;
    setSaveFailed(false);

    const parsed = endTripSchema.safeParse({
      trip_id: trip.tripId,
      end_at: new Date().toISOString(),
      end_odometer_km: endKm,
      end_fuel_level: parseReading(fuel),
      remarks,
    });

    if (!parsed.success) {
      setErrors(fieldErrorsFrom(parsed.error));
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      await enqueue({
        kind: 'end',
        tripId: trip.tripId,
        payload: parsed.data,
        label: trip.registrationNo,
      });
      onDone();
    } catch {
      setSaveFailed(true);
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <ScreenHeader title={strings.driver.endTrip} onBack={onDone} />
      <p className="text-base">
        <span className="font-semibold">{trip.registrationNo}</span>
        <span className="text-muted-foreground">
          {' · '}
          {strings.driver.startOdometer} {formatKm(trip.startOdometerKm)} {strings.common.km}
        </span>
      </p>

      <div className="flex flex-col gap-2">
        <Label htmlFor="end-odometer">{strings.driver.endOdometer}</Label>
        <Input
          id="end-odometer"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          className="h-12 text-lg"
          value={odometer}
          onChange={(e) => setOdometer(e.target.value)}
          aria-invalid={errors.end_odometer_km !== undefined}
          data-testid="end-odometer"
        />
        <FieldError message={errors.end_odometer_km} />
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {strings.driver.distance}
        </p>
        <p className="text-2xl font-semibold" data-testid="end-distance">
          {distance === null ? '—' : `${formatKm(distance)} ${strings.common.km}`}
        </p>
        {distance !== null && distance < 0 ? (
          <p
            role="alert"
            className="mt-2 rounded-md bg-status-due-surface px-3 py-2 text-sm text-status-due"
            data-testid="end-below-start"
          >
            {strings.driver.endBelowStart}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="end-fuel">{strings.driver.endFuel}</Label>
        <Input
          id="end-fuel"
          inputMode="decimal"
          autoComplete="off"
          className="h-12 text-lg"
          value={fuel}
          onChange={(e) => setFuel(e.target.value)}
          aria-invalid={errors.end_fuel_level !== undefined}
          data-testid="end-fuel"
        />
        <FieldError message={errors.end_fuel_level} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="end-remarks">{strings.driver.remarks}</Label>
        <Textarea
          id="end-remarks"
          maxLength={1000}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          aria-invalid={errors.remarks !== undefined}
          data-testid="end-remarks"
        />
        <FieldError message={errors.remarks} />
      </div>

      {saveFailed ? <FieldError message={strings.driver.saveFailed} /> : null}

      <Button type="submit" className="h-14 text-base" disabled={saving} data-testid="end-save">
        {saving ? strings.driver.saving : strings.driver.endTrip}
      </Button>
    </form>
  );
}
