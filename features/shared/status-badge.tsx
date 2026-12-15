import { Badge } from '@/components/ui/badge';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';
import type { AlertLevel, IssueSeverity, IssueStatus, VehicleStatus } from '@/lib/db';

/**
 * Status and alert-level badges.
 *
 * Change 002-vehicles-documents-detail / T9. Spec FR-05, FR-25, AC-17.
 * Decision D4.
 *
 * In features/shared/ rather than features/vehicles/ because the alerts
 * section needs it too, and a module reaching into another module's
 * components is the coupling D6 exists to prevent: change 005 owns alerts and
 * must be able to change that folder without touching the vehicle module.
 * Anything two modules both render belongs here.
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

/**
 * Which tone and which words a badge spends, as data.
 *
 * Separated from the JSX so decision D4 -- the one rule on this screen whose
 * failure is silent and expensive -- can be asserted without a DOM. Rendering
 * a null level green rather than grey would look entirely correct in a
 * screenshot, and the seed gives every one of the 50 vehicles an open alert,
 * so the grey path is not reachable from the live project at all (spec AC-10).
 * A pure function is reachable from anywhere.
 */
export function alertBadge(
  level: AlertLevel | null,
  unrecordedLabel?: string
): { tone: Tone; label: string } {
  // Not "no alerts" -- "nothing has looked". See the note on AlertLevelBadge.
  if (level === null) {
    return {
      tone: 'inactive',
      label: unrecordedLabel ?? strings.vehicles.detail.notEvaluated,
    };
  }

  return { tone: ALERT_TONE[level], label: strings.alertLevel[level] };
}

export function vehicleBadge(status: VehicleStatus): { tone: Tone; label: string } {
  return { tone: VEHICLE_TONE[status], label: strings.vehicleStatus[status] };
}

export function VehicleStatusBadge({
  status,
  className,
}: {
  status: VehicleStatus;
  className?: string;
}) {
  const { tone, label } = vehicleBadge(status);
  return <Badge className={cn(TONE[tone], className)}>{label}</Badge>;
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
  const { tone, label } = alertBadge(level, unrecordedLabel);
  return <Badge className={cn(TONE[tone], className)}>{label}</Badge>;
}

/**
 * A part's stock against its minimum.
 *
 * Change 003-parts-stock-ledger / T7. Spec NFR-3: green ok, amber below the
 * minimum, red at or below zero. Zero is "out" even when the minimum is zero:
 * a part with nothing on the shelf cannot be fitted, whatever its threshold.
 */
export type StockStatus = 'ok' | 'low' | 'out';

const STOCK_TONE: Record<StockStatus, Tone> = {
  ok: 'ok',
  low: 'upcoming',
  out: 'overdue',
};

export function stockStatus(qty: number, min: number): StockStatus {
  if (qty <= 0) return 'out';
  if (qty < min) return 'low';
  return 'ok';
}

export function stockBadge(qty: number, min: number): { tone: Tone; label: string } {
  const status = stockStatus(qty, min);
  return { tone: STOCK_TONE[status], label: strings.parts.status[status] };
}

export function StockStatusBadge({
  qty,
  min,
  className,
}: {
  qty: number;
  min: number;
  className?: string;
}) {
  const { tone, label } = stockBadge(qty, min);
  return <Badge className={cn(TONE[tone], className)}>{label}</Badge>;
}

/**
 * An issue's severity and status.
 *
 * Change 006-issue-reporting / T6. CLAUDE.md: green ok, amber due, red
 * broken. A minor issue reads green, a major one amber, and a stopped vehicle
 * red. A resolved issue reads green; an open one amber until someone has
 * started work, then upcoming.
 */
const SEVERITY_TONE: Record<IssueSeverity, Tone> = {
  minor: 'ok',
  major: 'due',
  vehicle_stopped: 'overdue',
};

const ISSUE_STATUS_TONE: Record<IssueStatus, Tone> = {
  reported: 'due',
  acknowledged: 'upcoming',
  in_progress: 'upcoming',
  resolved: 'ok',
};

export function issueSeverityBadge(severity: IssueSeverity): { tone: Tone; label: string } {
  return { tone: SEVERITY_TONE[severity], label: strings.issues.severities[severity] };
}

export function issueStatusBadge(status: IssueStatus): { tone: Tone; label: string } {
  return { tone: ISSUE_STATUS_TONE[status], label: strings.issues.statuses[status] };
}

export function IssueSeverityBadge({
  severity,
  className,
}: {
  severity: IssueSeverity;
  className?: string;
}) {
  const { tone, label } = issueSeverityBadge(severity);
  return <Badge className={cn(TONE[tone], className)}>{label}</Badge>;
}

export function IssueStatusBadge({
  status,
  className,
  ...rest
}: {
  status: IssueStatus;
  className?: string;
  'data-testid'?: string;
}) {
  const { tone, label } = issueStatusBadge(status);
  return (
    <Badge className={cn(TONE[tone], className)} data-status={status} {...rest}>
      {label}
    </Badge>
  );
}
