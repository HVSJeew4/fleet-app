'use client';

import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { AlertLevelBadge } from '@/features/shared/status-badge';
import type { DriverWarning } from '@/features/trips/types';
import type { IssueSeverity } from '@/lib/db';
import { strings } from '@/lib/strings';

/**
 * Small pieces every driver screen shares.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-12 … FR-17.
 */

export type Screen = 'home' | 'start' | 'refuel' | 'end' | 'issue' | 'history' | 'outbox';

/**
 * A typed reading from a text box: blank is undefined (the schema says
 * "Enter …"), and a comma is a decimal point, as an Italian keypad types it.
 */
export function parseReading(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return Number(trimmed.replace(',', '.'));
}

export function formatKm(value: number): string {
  return value.toLocaleString('en-GB', { maximumFractionDigits: 0 });
}

export function formatDateTime(value: string | number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Severity colours (change 006, FR-7): green minor, amber major, red vehicle
 * stopped, from the status tokens.
 */
export const SEVERITY_TONE: Record<IssueSeverity, string> = {
  minor: 'bg-status-ok-surface text-status-ok',
  major: 'bg-status-upcoming-surface text-status-upcoming',
  vehicle_stopped: 'bg-status-overdue-surface text-status-overdue',
};

export function ScreenHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        className="h-12 px-3"
        onClick={onBack}
        data-testid="driver-back"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
        {strings.driver.back}
      </Button>
      <h1 className="text-lg font-semibold">{title}</h1>
    </div>
  );
}

export function FieldError({ message, id }: { message: string | undefined; id?: string }) {
  if (message === undefined) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

/** Open alerts, worst first: amber for upcoming or due, red for overdue or expired. */
export function WarningList({ warnings }: { warnings: readonly DriverWarning[] }) {
  if (warnings.length === 0) {
    return <p className="text-sm text-muted-foreground">{strings.driver.noWarnings}</p>;
  }
  return (
    <ul className="flex flex-col gap-2" data-testid="driver-warnings">
      {warnings.map((w, i) => (
        <li key={`${w.level}-${w.title}-${i}`} className="flex items-start gap-2 text-sm">
          <AlertLevelBadge level={w.level} className="shrink-0" />
          <span>{w.title}</span>
        </li>
      ))}
    </ul>
  );
}
