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
import { ISSUE_CATEGORIES, ISSUE_SEVERITIES, reportIssueSchema } from '@/features/issues/driver-schema';
import { fieldErrorsFrom } from '@/features/trips/schema';
import type { IssueSeverity, PartCategory } from '@/lib/db';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';
import type { EffectiveTrip, OutboxDraft } from '@/offline/outbox-core';

import { FieldError, parseReading, ScreenHeader, SEVERITY_TONE } from './shared';

/**
 * Report issue on the trip in progress.
 *
 * Change 006-issue-reporting / T5. Spec FR-7, NFR-2, AC-13, AC-14.
 *
 * Like a refuel, the report is tied to the effective trip, so one made on a
 * trip started with no signal queues behind that start (D5). The status is
 * never chosen here: the database sets it (FR-2). "I fixed it" exists only
 * for a minor issue, and switching away from minor clears it, so the form can
 * never send the case the database refuses.
 */
export function ReportIssueScreen({
  trip,
  enqueue,
  onDone,
}: {
  trip: EffectiveTrip;
  enqueue: (draft: OutboxDraft) => Promise<unknown>;
  onDone: () => void;
}) {
  const [category, setCategory] = useState<PartCategory | ''>('');
  const [severity, setSeverity] = useState<IssueSeverity | null>(null);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [odometer, setOdometer] = useState(String(trip.startOdometerKm));
  const [fixed, setFixed] = useState(false);
  const [fixNotes, setFixNotes] = useState('');
  const [cost, setCost] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  function chooseSeverity(next: IssueSeverity) {
    setSeverity(next);
    if (next !== 'minor') setFixed(false);
  }

  function chooseCategory(value: string) {
    const match = ISSUE_CATEGORIES.find((c) => c === value);
    if (match !== undefined) setCategory(match);
  }

  async function save() {
    if (saving) return;
    setSaveFailed(false);

    const parsed = reportIssueSchema.safeParse({
      id: crypto.randomUUID(),
      trip_id: trip.tripId,
      reported_at: new Date().toISOString(),
      category: category === '' ? undefined : category,
      severity: severity ?? undefined,
      description,
      location_text: location,
      odometer_km: parseReading(odometer),
      fixed_by_driver: fixed,
      driver_fix_notes: fixed ? fixNotes : undefined,
      driver_cost: fixed ? parseReading(cost) : undefined,
    });

    if (!parsed.success) {
      setErrors(fieldErrorsFrom(parsed.error));
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      await enqueue({
        kind: 'issue',
        tripId: trip.tripId,
        payload: parsed.data,
        label: strings.driver.issueLabel(
          strings.driver.issueSeverities[parsed.data.severity],
          strings.parts.categories[parsed.data.category]
        ),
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
      <ScreenHeader title={strings.driver.reportIssue} onBack={onDone} />
      <p className="text-base font-semibold">{trip.registrationNo}</p>

      <div className="flex flex-col gap-2">
        <Label htmlFor="issue-category">{strings.driver.issueCategory}</Label>
        <Select value={category} onValueChange={chooseCategory}>
          <SelectTrigger
            id="issue-category"
            className="h-12 w-full text-base"
            data-testid="issue-category"
            aria-invalid={errors.category !== undefined}
          >
            <SelectValue placeholder={strings.driver.chooseCategory} />
          </SelectTrigger>
          <SelectContent position="popper">
            {ISSUE_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c} className="min-h-12 text-base">
                {strings.parts.categories[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError message={errors.category} />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{strings.driver.issueSeverity}</legend>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label={strings.driver.issueSeverity}>
          {ISSUE_SEVERITIES.map((s) => {
            const pressed = severity === s;
            return (
              <Button
                key={s}
                type="button"
                variant="outline"
                aria-pressed={pressed}
                onClick={() => chooseSeverity(s)}
                data-testid={`issue-severity-${s}`}
                className={cn(
                  'h-auto min-h-14 whitespace-normal px-2 text-base',
                  pressed && cn('border-current hover:opacity-90', SEVERITY_TONE[s])
                )}
              >
                {strings.driver.issueSeverities[s]}
              </Button>
            );
          })}
        </div>
        <FieldError message={errors.severity} />
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="issue-description">{strings.driver.issueDescription}</Label>
        <Textarea
          id="issue-description"
          maxLength={1000}
          className="min-h-24 text-base"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-invalid={errors.description !== undefined}
          data-testid="issue-description"
        />
        <FieldError message={errors.description} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="issue-location">{strings.driver.location}</Label>
        <Input
          id="issue-location"
          maxLength={120}
          className="h-12 text-lg"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          aria-invalid={errors.location_text !== undefined}
          data-testid="issue-location"
        />
        <FieldError message={errors.location_text} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="issue-odometer">{strings.driver.issueOdometer}</Label>
        <Input
          id="issue-odometer"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          className="h-12 text-lg"
          value={odometer}
          onChange={(e) => setOdometer(e.target.value)}
          aria-invalid={errors.odometer_km !== undefined}
          data-testid="issue-odometer"
        />
        <FieldError message={errors.odometer_km} />
      </div>

      {severity === 'minor' ? (
        <div className="flex flex-col gap-3">
          <Button
            type="button"
            variant="outline"
            aria-pressed={fixed}
            onClick={() => setFixed((f) => !f)}
            data-testid="issue-fixed"
            className={cn(
              'h-12 text-base',
              fixed &&
                'border-status-ok bg-status-ok-surface text-status-ok hover:bg-status-ok-surface hover:text-status-ok'
            )}
          >
            {strings.driver.issueFixed}
          </Button>
          <FieldError message={errors.fixed_by_driver} />
          {fixed ? (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="issue-fix-notes">{strings.driver.issueFixNotes}</Label>
                <Textarea
                  id="issue-fix-notes"
                  maxLength={500}
                  className="text-base"
                  value={fixNotes}
                  onChange={(e) => setFixNotes(e.target.value)}
                  aria-invalid={errors.driver_fix_notes !== undefined}
                  data-testid="issue-fix-notes"
                />
                <FieldError message={errors.driver_fix_notes} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="issue-cost">{strings.driver.issueCost}</Label>
                <Input
                  id="issue-cost"
                  inputMode="decimal"
                  autoComplete="off"
                  className="h-12 text-lg"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  aria-invalid={errors.driver_cost !== undefined}
                  data-testid="issue-cost"
                />
                <FieldError message={errors.driver_cost} />
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {saveFailed ? <FieldError message={strings.driver.saveFailed} /> : null}

      <Button type="submit" className="h-14 text-base" disabled={saving} data-testid="issue-save">
        {saving ? strings.driver.saving : strings.driver.save}
      </Button>
    </form>
  );
}
