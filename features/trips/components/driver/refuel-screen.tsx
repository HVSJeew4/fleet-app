'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { refuelSchema } from '@/features/refuels/schema';
import { fieldErrorsFrom } from '@/features/trips/schema';
import { strings } from '@/lib/strings';
import type { EffectiveTrip, OutboxDraft } from '@/offline/outbox-core';

import { FieldError, parseReading, ScreenHeader } from './shared';

/**
 * Log refuel on the trip in progress.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-14, EC-2.
 *
 * The trip id comes from the effective trip, so a refuel on a trip that was
 * started with no signal queues behind that start and syncs after it.
 */
export function RefuelScreen({
  trip,
  enqueue,
  onDone,
}: {
  trip: EffectiveTrip;
  enqueue: (draft: OutboxDraft) => Promise<unknown>;
  onDone: () => void;
}) {
  const [litres, setLitres] = useState('');
  const [cost, setCost] = useState('');
  const [odometer, setOdometer] = useState('');
  const [location, setLocation] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  async function save() {
    if (saving) return;
    setSaveFailed(false);

    const parsed = refuelSchema.safeParse({
      id: crypto.randomUUID(),
      trip_id: trip.tripId,
      at: new Date().toISOString(),
      odometer_km: parseReading(odometer),
      litres: parseReading(litres),
      cost: parseReading(cost),
      location_text: location,
    });

    if (!parsed.success) {
      setErrors(fieldErrorsFrom(parsed.error));
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      await enqueue({
        kind: 'refuel',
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
      <ScreenHeader title={strings.driver.logRefuel} onBack={onDone} />
      <p className="text-base font-semibold">{trip.registrationNo}</p>

      <div className="flex flex-col gap-2">
        <Label htmlFor="refuel-litres">{strings.driver.litres}</Label>
        <Input
          id="refuel-litres"
          inputMode="decimal"
          autoComplete="off"
          className="h-12 text-lg"
          value={litres}
          onChange={(e) => setLitres(e.target.value)}
          aria-invalid={errors.litres !== undefined}
          data-testid="refuel-litres"
        />
        <FieldError message={errors.litres} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="refuel-cost">{strings.driver.costEur}</Label>
        <Input
          id="refuel-cost"
          inputMode="decimal"
          autoComplete="off"
          className="h-12 text-lg"
          value={cost}
          onChange={(e) => setCost(e.target.value)}
          aria-invalid={errors.cost !== undefined}
          data-testid="refuel-cost"
        />
        <FieldError message={errors.cost} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="refuel-odometer">{strings.driver.odometerKm}</Label>
        <Input
          id="refuel-odometer"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          className="h-12 text-lg"
          value={odometer}
          onChange={(e) => setOdometer(e.target.value)}
          aria-invalid={errors.odometer_km !== undefined}
          data-testid="refuel-odometer"
        />
        <FieldError message={errors.odometer_km} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="refuel-location">{strings.driver.location}</Label>
        <Input
          id="refuel-location"
          maxLength={120}
          className="h-12 text-lg"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          aria-invalid={errors.location_text !== undefined}
          data-testid="refuel-location"
        />
        <FieldError message={errors.location_text} />
      </div>

      {saveFailed ? <FieldError message={strings.driver.saveFailed} /> : null}

      <Button type="submit" className="h-14 text-base" disabled={saving} data-testid="refuel-save">
        {saving ? strings.driver.saving : strings.driver.save}
      </Button>
    </form>
  );
}
