'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  CHECK_ITEMS,
  fieldErrorsFrom,
  startTripSchema,
  type CheckInput,
} from '@/features/trips/schema';
import { optionWarnings } from '@/features/trips/types';
import type { CheckItem, CheckResult, TripOptionRow } from '@/lib/db';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';
import type { OutboxDraft } from '@/offline/outbox-core';

import { FieldError, parseReading, ScreenHeader, WarningList } from './shared';

/**
 * Start trip: vehicle, readings and the five pre-trip checks.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-13, EC-2.
 *
 * The form is validated with startTripSchema before it is queued, so the
 * outbox only ever holds a payload the server action will also accept. The
 * trip id and start time are made here, on the phone, at the moment of Save.
 */

type CheckState = Partial<Record<CheckItem, { result: CheckResult; comment: string }>>;

export function StartTripScreen({
  options,
  enqueue,
  onDone,
}: {
  options: readonly TripOptionRow[];
  enqueue: (draft: OutboxDraft) => Promise<unknown>;
  onDone: () => void;
}) {
  const [vehicleId, setVehicleId] = useState('');
  const [odometer, setOdometer] = useState('');
  const [fuel, setFuel] = useState('');
  const [checks, setChecks] = useState<CheckState>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const option = options.find((o) => o.vehicle_id === vehicleId);

  function chooseVehicle(id: string) {
    setVehicleId(id);
    const chosen = options.find((o) => o.vehicle_id === id);
    if (chosen !== undefined) setOdometer(String(chosen.current_odometer_km));
  }

  function setCheck(item: CheckItem, result: CheckResult) {
    setChecks((prev) => ({ ...prev, [item]: { result, comment: prev[item]?.comment ?? '' } }));
  }

  function setComment(item: CheckItem, comment: string) {
    setChecks((prev) => {
      const current = prev[item];
      return current === undefined ? prev : { ...prev, [item]: { ...current, comment } };
    });
  }

  async function save() {
    if (saving) return;
    setSaveFailed(false);

    const answered: CheckInput[] = CHECK_ITEMS.flatMap((item) => {
      const c = checks[item];
      if (c === undefined) return [];
      return [{ item, result: c.result, comment: c.result === 'not_ok' ? c.comment : undefined }];
    });

    const parsed = startTripSchema.safeParse({
      id: crypto.randomUUID(),
      vehicle_id: vehicleId,
      start_at: new Date().toISOString(),
      start_odometer_km: parseReading(odometer),
      start_fuel_level: parseReading(fuel),
      tank_capacity_l: option?.tank_capacity_l ?? null,
      checks: answered,
    });

    if (!parsed.success) {
      setErrors(fieldErrorsFrom(parsed.error));
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      await enqueue({
        kind: 'start',
        tripId: parsed.data.id,
        payload: parsed.data,
        label: option?.registration_no,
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
      <ScreenHeader title={strings.driver.startTrip} onBack={onDone} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="start-vehicle">{strings.driver.vehicle}</Label>
        {options.length === 0 ? (
          <p className="text-sm text-muted-foreground">{strings.driver.noVehiclesAvailable}</p>
        ) : (
          <Select value={vehicleId} onValueChange={chooseVehicle}>
            <SelectTrigger
              id="start-vehicle"
              className="h-12 w-full text-base"
              data-testid="start-vehicle"
              aria-invalid={errors.vehicle_id !== undefined}
            >
              <SelectValue placeholder={strings.driver.chooseVehicle} />
            </SelectTrigger>
            <SelectContent position="popper">
              {options.map((o) => (
                <SelectItem key={o.vehicle_id} value={o.vehicle_id} className="min-h-12 text-base">
                  {o.registration_no} · {o.make} {o.model}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <FieldError message={errors.vehicle_id} />
        {option !== undefined ? (
          <div className="rounded-xl border border-border bg-card p-3">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {strings.driver.warnings}
            </p>
            <WarningList warnings={optionWarnings(option.warnings)} />
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="start-odometer">{strings.driver.odometerKm}</Label>
        <Input
          id="start-odometer"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          className="h-12 text-lg"
          value={odometer}
          onChange={(e) => setOdometer(e.target.value)}
          aria-invalid={errors.start_odometer_km !== undefined}
          data-testid="start-odometer"
        />
        <FieldError message={errors.start_odometer_km} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="start-fuel">{strings.driver.fuelLitres}</Label>
        <Input
          id="start-fuel"
          inputMode="decimal"
          autoComplete="off"
          className="h-12 text-lg"
          value={fuel}
          onChange={(e) => setFuel(e.target.value)}
          aria-invalid={errors.start_fuel_level !== undefined}
          data-testid="start-fuel"
        />
        {option !== undefined ? (
          <p className="text-xs text-muted-foreground">
            {strings.driver.tankCapacity(option.tank_capacity_l)}
          </p>
        ) : null}
        <FieldError message={errors.start_fuel_level} />
      </div>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-sm font-medium">{strings.driver.checks}</legend>
        {CHECK_ITEMS.map((item, index) => {
          const c = checks[item];
          return (
            <div key={item} className="flex flex-col gap-2">
              <p className="text-sm font-medium">{strings.driver.checkItems[item]}</p>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label={strings.driver.checkItems[item]}>
                <CheckToggle
                  label={strings.driver.checkOk}
                  pressed={c?.result === 'ok'}
                  tone="ok"
                  testId={`check-${item}-ok`}
                  onClick={() => setCheck(item, 'ok')}
                />
                <CheckToggle
                  label={strings.driver.checkNotOk}
                  pressed={c?.result === 'not_ok'}
                  tone="not_ok"
                  testId={`check-${item}-not_ok`}
                  onClick={() => setCheck(item, 'not_ok')}
                />
              </div>
              {c?.result === 'not_ok' ? (
                <>
                  <Label htmlFor={`check-${item}-comment`} className="text-sm">
                    {strings.driver.checkComment}
                  </Label>
                  <Textarea
                    id={`check-${item}-comment`}
                    maxLength={500}
                    value={c.comment}
                    onChange={(e) => setComment(item, e.target.value)}
                    data-testid={`check-${item}-comment`}
                  />
                </>
              ) : null}
              <FieldError message={errors[`checks.${index}.comment`]} />
            </div>
          );
        })}
        <FieldError message={errors.checks} />
      </fieldset>

      {saveFailed ? <FieldError message={strings.driver.saveFailed} /> : null}

      <Button
        type="submit"
        className="h-14 text-base"
        disabled={saving || options.length === 0}
        data-testid="start-save"
      >
        {saving ? strings.driver.saving : strings.driver.startTrip}
      </Button>
    </form>
  );
}

function CheckToggle({
  label,
  pressed,
  tone,
  testId,
  onClick,
}: {
  label: string;
  pressed: boolean;
  tone: 'ok' | 'not_ok';
  testId: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={pressed}
      onClick={onClick}
      data-testid={testId}
      className={cn(
        'h-12 text-base',
        pressed &&
          (tone === 'ok'
            ? 'border-status-ok bg-status-ok-surface text-status-ok hover:bg-status-ok-surface hover:text-status-ok'
            : 'border-status-overdue bg-status-overdue-surface text-status-overdue hover:bg-status-overdue-surface hover:text-status-overdue')
      )}
    >
      {label}
    </Button>
  );
}
