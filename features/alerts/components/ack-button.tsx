'use client';

import { useActionState } from 'react';

import { Button } from '@/components/ui/button';
import { strings } from '@/lib/strings';

import { acknowledgeAlerts } from '../actions';
import type { AckState } from '../schema';

/**
 * Acknowledge one alert (FR-9, FR-14). Its own form, so it can sit in a table
 * cell or a list row next to anything else.
 */
export function AckButton({ alertId }: { alertId: string }) {
  const [state, formAction, pending] = useActionState<AckState, FormData>(acknowledgeAlerts, {});

  return (
    <form action={formAction} className="inline-flex items-center gap-2">
      <input type="hidden" name="ids" value={alertId} />
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={pending}
        data-testid={`alert-ack-${alertId}`}
      >
        {strings.alerts.acknowledge}
      </Button>
      {state.error === undefined ? null : (
        <span role="alert" className="text-xs text-destructive">
          {state.error}
        </span>
      )}
    </form>
  );
}
