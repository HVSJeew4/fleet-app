/**
 * Alert thresholds.
 *
 * Change 001-foundation-auth-shell / T9. Spec FR-18 defaults.
 *
 * These mirror the defaults in `fn_setting_int` (supabase/migrations/0004_functions.sql).
 * The database is the authority (design decision 3); this module exists so the
 * same numbers can drive a "next service in 1,400 km" label without a round trip,
 * and so the arithmetic is unit-testable without Postgres.
 *
 * BRD FR-ALR-04: "Thresholds are configurable." They live in the `settings`
 * table as rows, so the client changes them without a migration.
 */

export interface Thresholds {
  /** A service is "upcoming" within this many kilometres of its due point. */
  upcomingKm: number;
  /** A service is "upcoming" within this many days of its due date. */
  upcomingDays: number;
  /** A document is "upcoming" within this many days of expiry. BRD FR-ALR-05. */
  documentUpcomingDays: number;
  /** Fuel use above the vehicle's average by this percentage raises an alert. */
  fuelAnomalyPct: number;
  /** The window, in days, over which that average is taken. */
  fuelAnomalyWindowDays: number;
  /** An open trip older than this many days is flagged. ARCHITECTURE 7.1. */
  staleTripDays: number;
}

/** ARCHITECTURE 7: "Upcoming within 2,000 km or 30 days". */
export const DEFAULT_THRESHOLDS: Readonly<Thresholds> = Object.freeze({
  upcomingKm: 2000,
  upcomingDays: 30,
  documentUpcomingDays: 30,
  fuelAnomalyPct: 20,
  fuelAnomalyWindowDays: 90,
  staleTripDays: 7,
});

/** The `settings` keys these map to, so the names live in exactly one place. */
export const THRESHOLD_SETTING_KEYS: Readonly<Record<keyof Thresholds, string>> =
  Object.freeze({
    upcomingKm: 'alert.upcoming_km',
    upcomingDays: 'alert.upcoming_days',
    documentUpcomingDays: 'alert.document_upcoming_days',
    fuelAnomalyPct: 'alert.fuel_anomaly_pct',
    fuelAnomalyWindowDays: 'alert.fuel_anomaly_window_days',
    staleTripDays: 'alert.stale_trip_days',
  });

/** One row of the `settings` table, as it arrives from Postgres. */
export interface SettingRow {
  key: string;
  value: unknown;
}

/**
 * Coerce a stored setting to a positive integer.
 *
 * Returns `null` for anything that is not one — including `true`, `[]`, `{}`,
 * `"12abc"`, `NaN`, `Infinity`, negatives and zero — so the caller falls back
 * to the default. A malformed threshold must not break every alert in the
 * system (spec T9), and a zero or negative threshold is not a stricter rule,
 * it is a broken one.
 */
function toPositiveInt(value: unknown): number | null {
  let n: number;

  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    // Number('') is 0 and Number(' ') is 0; neither is a threshold.
    if (trimmed === '') return null;
    n = Number(trimmed);
  } else {
    // Booleans, null, undefined, arrays and objects are never thresholds.
    return null;
  }

  if (!Number.isFinite(n)) return null;
  if (!Number.isInteger(n)) return null;
  if (n <= 0) return null;

  return n;
}

/**
 * Build a `Thresholds` from `settings` rows, falling back per field.
 *
 * Per field, deliberately: one malformed row should cost its own threshold,
 * not all six.
 */
export function parseThresholds(
  rows: readonly SettingRow[] | null | undefined,
  defaults: Readonly<Thresholds> = DEFAULT_THRESHOLDS,
): Thresholds {
  const byKey = new Map<string, unknown>();
  for (const row of rows ?? []) {
    if (row && typeof row.key === 'string') {
      byKey.set(row.key, row.value);
    }
  }

  const resolve = (field: keyof Thresholds): number =>
    toPositiveInt(byKey.get(THRESHOLD_SETTING_KEYS[field])) ?? defaults[field];

  return {
    upcomingKm: resolve('upcomingKm'),
    upcomingDays: resolve('upcomingDays'),
    documentUpcomingDays: resolve('documentUpcomingDays'),
    fuelAnomalyPct: resolve('fuelAnomalyPct'),
    fuelAnomalyWindowDays: resolve('fuelAnomalyWindowDays'),
    staleTripDays: resolve('staleTripDays'),
  };
}

/**
 * Alert levels. Mirrors the `alert_level` enum.
 *
 * `expired` is the document wording for what a service calls `overdue`
 * (BRD FR-ALR-05 against FR-ALR-04); the two rank equally.
 */
export type AlertLevel = 'ok' | 'upcoming' | 'due' | 'overdue' | 'expired';

/** Mirrors `fn_alert_level_rank`. Used to pick the worse of two dimensions. */
export function alertLevelRank(level: AlertLevel): number {
  switch (level) {
    case 'ok':
      return 0;
    case 'upcoming':
      return 1;
    case 'due':
      return 2;
    case 'overdue':
    case 'expired':
      return 3;
  }
}

/** The worse of two levels. "Whichever comes first" (BRD FR-ALR-01). */
export function worstLevel(a: AlertLevel, b: AlertLevel): AlertLevel {
  return alertLevelRank(a) >= alertLevelRank(b) ? a : b;
}
