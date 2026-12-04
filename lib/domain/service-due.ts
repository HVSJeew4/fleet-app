/**
 * Service-due arithmetic.
 *
 * Change 001-foundation-auth-shell / T10. Spec FR-42.
 *
 * Mirrors `recalc_service_status` and `fn_alert_level`
 * (supabase/migrations/0004_functions.sql). The database is the authority
 * (design decision 3); this is for display and for fast unit tests.
 *
 * BRD FR-ALR-01: a rule carries "a kilometre interval, a time interval, or both
 * (whichever comes first)".
 * BRD FR-ALR-03: "The system calculates the next due point from the last service
 * record and the current odometer."
 *
 * Pure: no I/O and no clock. `today` is a parameter, so the tests are not
 * hostage to the date they run on.
 */

import {
  DEFAULT_THRESHOLDS,
  worstLevel,
  type AlertLevel,
  type Thresholds,
} from './thresholds';

/** A service rule, as stored in `service_rules`. */
export interface ServiceRule {
  serviceType: string;
  /** Kilometres between services. Null means this rule is not km-based. */
  intervalKm: number | null;
  /** Months between services. Null means this rule is not time-based. */
  intervalMonths: number | null;
}

/** What is known about the last time this service was done. */
export interface ServiceBaseline {
  /** Date of the last service of this type, or null if never serviced. */
  lastDoneDate: Date | null;
  /** Odometer at the last service of this type, or null if never serviced. */
  lastDoneKm: number | null;
  /** The vehicle's purchase date — the fallback baseline. Spec EC-03. */
  purchaseDate: Date | null;
  /** The vehicle's current odometer. */
  currentKm: number;
}

export interface ServiceDue {
  serviceType: string;
  /** Odometer at which this service falls due, or null if not km-based. */
  nextDueKm: number | null;
  /** Date on which this service falls due, or null if not time-based. */
  nextDueDate: Date | null;
  /** Kilometres remaining. Negative when overdue. Null if not km-based. */
  kmRemaining: number | null;
  /** Days remaining. Negative when overdue. Null if not time-based. */
  daysRemaining: number | null;
  level: AlertLevel;
  /**
   * True when neither dimension could be evaluated — never serviced and no
   * purchase date. Reported as "no baseline" rather than a cheerful "ok".
   * Spec EC-03.
   */
  hasBaseline: boolean;
}

const MS_PER_DAY = 86_400_000;

/** Midnight UTC for a date, so day arithmetic is not perturbed by clock time. */
function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/** Whole days from `from` to `to`. Negative when `to` is in the past. */
export function daysBetween(from: Date, to: Date): number {
  return Math.round(
    (startOfUtcDay(to).getTime() - startOfUtcDay(from).getTime()) / MS_PER_DAY,
  );
}

/**
 * Add whole months, clamping to the end of the target month.
 *
 * Mirrors Postgres `make_interval(months => n)`: 31 January plus one month is
 * 28 February, not 3 March. JavaScript's `setMonth` overflows instead, which
 * would make a service fall due on the wrong side of a month boundary.
 */
export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  const targetMonthStart = new Date(Date.UTC(year, month + months, 1));
  const daysInTargetMonth = new Date(
    Date.UTC(
      targetMonthStart.getUTCFullYear(),
      targetMonthStart.getUTCMonth() + 1,
      0,
    ),
  ).getUTCDate();

  return new Date(
    Date.UTC(
      targetMonthStart.getUTCFullYear(),
      targetMonthStart.getUTCMonth(),
      Math.min(day, daysInTargetMonth),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

/**
 * Level by distance. Mirrors the km branch of `fn_alert_level`.
 *
 * Past the due point is `overdue`; exactly on it is `due`; inside the threshold
 * is `upcoming`.
 */
function levelByKm(
  nextDueKm: number | null,
  currentKm: number,
  upcomingKm: number,
): AlertLevel {
  if (nextDueKm === null) return 'ok';
  if (currentKm > nextDueKm) return 'overdue';
  if (currentKm === nextDueKm) return 'due';
  if (currentKm >= nextDueKm - upcomingKm) return 'upcoming';
  return 'ok';
}

/** Level by date. Mirrors the date branch of `fn_alert_level`. */
function levelByDate(
  nextDueDate: Date | null,
  today: Date,
  upcomingDays: number,
): AlertLevel {
  if (nextDueDate === null) return 'ok';
  const remaining = daysBetween(today, nextDueDate);
  if (remaining < 0) return 'overdue';
  if (remaining === 0) return 'due';
  if (remaining <= upcomingDays) return 'upcoming';
  return 'ok';
}

/**
 * Compute the next due point and alert level for one rule on one vehicle.
 *
 * Edge cases handled, per spec:
 * - EC-03 never serviced → fall back to `purchaseDate` and odometer 0; with no
 *   purchase date either, `hasBaseline` is false and the level is `ok`.
 * - EC-04 a rule with only one interval is evaluated on that dimension alone;
 *   with neither, it schedules nothing.
 * - "Whichever comes first" → the worse of the two levels wins.
 */
export function computeServiceDue(
  rule: ServiceRule,
  baseline: ServiceBaseline,
  today: Date,
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): ServiceDue {
  const neverServiced = baseline.lastDoneDate === null;

  // Spec EC-03: fall back to the purchase baseline.
  const baseDate = neverServiced ? baseline.purchaseDate : baseline.lastDoneDate;
  const baseKm = neverServiced ? 0 : (baseline.lastDoneKm ?? 0);

  // Spec EC-04: a null interval means that dimension schedules nothing.
  // Guarding on > 0 as well, because an interval of 0 would make every service
  // permanently due.
  const nextDueKm =
    rule.intervalKm !== null && rule.intervalKm > 0 ? baseKm + rule.intervalKm : null;

  const nextDueDate =
    rule.intervalMonths !== null && rule.intervalMonths > 0 && baseDate !== null
      ? addMonths(baseDate, rule.intervalMonths)
      : null;

  const hasBaseline = nextDueKm !== null || nextDueDate !== null;

  const level: AlertLevel = hasBaseline
    ? worstLevel(
        levelByKm(nextDueKm, baseline.currentKm, thresholds.upcomingKm),
        levelByDate(nextDueDate, today, thresholds.upcomingDays),
      )
    : 'ok';

  return {
    serviceType: rule.serviceType,
    nextDueKm,
    nextDueDate,
    kmRemaining: nextDueKm === null ? null : nextDueKm - baseline.currentKm,
    daysRemaining: nextDueDate === null ? null : daysBetween(today, nextDueDate),
    level,
    hasBaseline,
  };
}

/**
 * Pick the rule that applies, when a vehicle-level and a type-level rule share
 * a `serviceType`.
 *
 * Spec EC-06 / ARCHITECTURE 5.1: "A vehicle-level rule overrides a type-level
 * rule." Mirrors the `distinct on` in `recalc_service_status`.
 */
export function resolveRules<T extends ServiceRule & { vehicleId: string | null }>(
  rules: readonly T[],
): T[] {
  const byType = new Map<string, T>();
  for (const rule of rules) {
    const existing = byType.get(rule.serviceType);
    if (existing === undefined || (existing.vehicleId === null && rule.vehicleId !== null)) {
      byType.set(rule.serviceType, rule);
    }
  }
  return [...byType.values()];
}
