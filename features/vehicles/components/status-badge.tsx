import { Badge } from '@/components/ui/badge';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';
import type { AlertLevel, VehicleStatus } from '@/lib/db';

/**
 * Status and alert-level badges.
 *
 * Change 002-vehicles-documents-detail / T9. Spec FR-05, FR-25. Decision D4.
 *
 * CLAUDE.md UI rules: "Status colours: green ok, amber upcoming/due, red
 * overdue/broken" and "no custom colour hex in components". Change 001 put
 * that vocabulary into app/globals.css as tokens — `--status-ok`,
 * `--status-upcoming`, `--status-due`, `--status-overdue`, `--status-inactive`
 * — each with a surface and a foreground, defined for light and dark. These
 * badges spend those tokens and define nothing of their own.
 */

const TONE = {
  ok: 'border-transparent bg-status-ok-surface text-status-ok',
  upcoming: 'border-transparent bg-status-upcoming-surface text-status-upcoming',
  due: 'border-transparent bg-status-due-surface text-status-due',
  overdue: 'border-transparent bg-status-overdue-surface text-status-overdue',
  inactive: 'border-transparent bg-status-inactive-surface text-status-inactive',
} as const;

type Tone = keyof typeof TONE;

// 'expired' is a document that has run out; 'overdue' is a service that has
// been missed. They read differently and they are the same degree of wrong, so
// they share the red.
const ALERT_TONE: Record<AlertLevel, Tone> = {
  ok: 'ok',
  upcoming: 'upcoming',
  due: 'due',
  overdue: 'overdue',
  expired: 'overdue',
};

const VEHICLE_TONE: Record<VehicleStatus, Tone> = {
  active: 'ok',
  on_trip: 'ok',
  in_maintenance: 'upcoming',
  broken_down: 'overdue',
  inactive: 'inactive',
};

export function VehicleStatusBadge({
  status,
  className,
}: {
  status: VehicleStatus;
  className?: string;
}) {
  return (
    <Badge className={cn(TONE[VEHICLE_TONE[status]], className)}>
      {strings.vehicleStatus[status]}
    </Badge>
  );
}

/**
 * The worst open alert on a vehicle, or the fact that nothing has looked yet.
 *
 * Decision D4: a null level renders grey and says "not evaluated yet". It does
 * not render green. pg_cron is change 005, so for now an unswept vehicle is
 * the normal case rather than an edge one — and "we have not checked" shown as
 * "nothing is wrong" is the single most expensive mistake this screen could
 * make. The same applies to a document with no expiry date (spec EC-05), which
 * is unknown rather than fine.
 */
export function AlertLevelBadge({
  level,
  unrecordedLabel,
  className,
}: {
  level: AlertLevel | null;
  /** What "no level" means here — not evaluated, or no expiry recorded. */
  unrecordedLabel?: string;
  className?: string;
}) {
  if (level === null) {
    return (
      <Badge className={cn(TONE.inactive, className)}>
        {unrecordedLabel ?? strings.vehicles.detail.notEvaluated}
      </Badge>
    );
  }

  return (
    <Badge className={cn(TONE[ALERT_TONE[level]], className)}>
      {strings.alertLevel[level]}
    </Badge>
  );
}
