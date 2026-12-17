'use client';

import { useActionState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Thresholds } from '@/lib/domain/thresholds';
import { strings } from '@/lib/strings';

import { saveThresholds } from '../actions';
import { THRESHOLD_FIELDS, type ThresholdsFormState } from '../schema';

/**
 * Alert thresholds (FR-17). The Owner sees the same fields read-only and no
 * button; the action and RLS are what actually refuse (EC-8).
 */
export function ThresholdsForm({ values, mayWrite }: { values: Thresholds; mayWrite: boolean }) {
  const [state, formAction, pending] = useActionState<ThresholdsFormState, FormData>(
    saveThresholds,
    {}
  );
  const t = strings.settings.thresholds;

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {THRESHOLD_FIELDS.map((field) => {
          const error = state.fieldErrors?.[field];
          return (
            <div key={field} className="flex flex-col gap-2">
              <Label htmlFor={`threshold-${field}`}>{t[field]}</Label>
              <Input
                id={`threshold-${field}`}
                name={field}
                type="number"
                inputMode="numeric"
                min={1}
                defaultValue={values[field]}
                readOnly={!mayWrite}
                aria-invalid={error !== undefined}
                data-testid={`threshold-${field}`}
              />
              {error === undefined ? null : <p className="text-sm text-destructive">{error}</p>}
            </div>
          );
        })}
      </div>

      {mayWrite ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending} data-testid="thresholds-save">
            {t.save}
          </Button>
          <span className="text-sm text-muted-foreground">{t.help}</span>
          {state.ok === true ? (
            <span role="status" className="text-sm text-status-ok" data-testid="thresholds-saved">
              {state.unchanged === true ? t.unchanged : t.saved}
            </span>
          ) : null}
          {state.error === undefined ? null : (
            <span role="alert" className="text-sm text-destructive">
              {state.error}
            </span>
          )}
        </div>
      ) : null}
    </form>
  );
}
