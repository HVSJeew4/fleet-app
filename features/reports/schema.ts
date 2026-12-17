import { z } from 'zod';

/**
 * The date range and vehicle filter every report and the dashboard share.
 *
 * Change 008-dashboards-reports / T4. Spec FR-4, AC-10. Design D6.
 *
 * The URL holds `from`, `to` (YYYY-MM-DD) and `vehicle`. The preset is not
 * stored: it is recognised from the dates, so a link with custom dates that
 * happen to equal "this month" shows "This month" selected. Anything invalid
 * falls back to the default (last 12 months) and never throws — a bad link is
 * a reason to show the default, not an error page.
 *
 * `today` is an argument so the presets can be tested; the pages pass
 * romeToday(), because the fleet's day turns over in Italy (spec definitions).
 */

/** Backward-looking presets: the dashboard and the history reports. */
export const RANGE_PRESETS = ['this_month', 'last_3_months', 'last_12_months', 'year_to_date'] as const;

/**
 * Forward-looking presets: the expiry calendar (change 009, spec FR-5).
 * Each starts today and ends N days ahead.
 */
export const FUTURE_PRESETS = ['next_30_days', 'next_90_days', 'next_180_days'] as const;

export type RangePreset = (typeof RANGE_PRESETS)[number] | (typeof FUTURE_PRESETS)[number];

export const DEFAULT_PRESET: RangePreset = 'last_12_months';

/** Same limit as fn_report_guard (22023 above it), so the page never asks for a refused range. */
export const MAX_RANGE_DAYS = 1830;

export interface ReportRange {
  from: string;
  to: string;
  preset: RangePreset | 'custom';
  vehicle?: string;
}

const isoDate = z.iso.date();
const vehicleId = z.guid();

const DAY_MS = 86_400_000;

function toUtc(date: string): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** First day of the month `monthsBack` months before the month of `today`. */
function monthStart(today: string, monthsBack: number): string {
  return fromUtc(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - monthsBack, 1));
}

/**
 * The preset's dates. Each ends today and starts on the first of a month, so
 * the month charts show whole buckets: "last 12 months" is this month and the
 * eleven before it.
 */
export function presetRange(preset: RangePreset, today: string): { from: string; to: string } {
  switch (preset) {
    case 'this_month':
      return { from: monthStart(today, 0), to: today };
    case 'last_3_months':
      return { from: monthStart(today, 2), to: today };
    case 'last_12_months':
      return { from: monthStart(today, 11), to: today };
    case 'year_to_date':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'next_30_days':
      return { from: today, to: addDays(today, 30) };
    case 'next_90_days':
      return { from: today, to: addDays(today, 90) };
    case 'next_180_days':
      return { from: today, to: addDays(today, 180) };
  }
}

function presetFor(
  from: string,
  to: string,
  today: string,
  presets: readonly RangePreset[]
): RangePreset | 'custom' {
  for (const preset of presets) {
    const r = presetRange(preset, today);
    if (r.from === from && r.to === to) return preset;
  }
  return 'custom';
}

function first(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v === undefined || v.trim() === '' ? undefined : v.trim();
}

/** A real calendar date: z.iso.date() alone accepts 2026-02-31. */
function validDate(value: string | undefined): string | undefined {
  if (value === undefined || !isoDate.safeParse(value).success) return undefined;
  return fromUtc(toUtc(value)) === value ? value : undefined;
}

/**
 * URL params to a range. Invalid parts are dropped; a bad range becomes the
 * default. `defaultPreset` and `presets` let the expiry calendar look ahead
 * (009); every 008 caller keeps the backward defaults.
 */
export function rangeFromParams(
  searchParams: Record<string, string | string[] | undefined>,
  today: string,
  defaultPreset: RangePreset = DEFAULT_PRESET,
  presets: readonly RangePreset[] = RANGE_PRESETS
): ReportRange {
  const from = validDate(first(searchParams.from));
  const to = validDate(first(searchParams.to));
  const vehicleRaw = first(searchParams.vehicle);
  const vehicle =
    vehicleRaw !== undefined && vehicleId.safeParse(vehicleRaw).success ? vehicleRaw : undefined;

  let dates: { from: string; to: string };
  if (
    from !== undefined &&
    to !== undefined &&
    from <= to &&
    (toUtc(to) - toUtc(from)) / DAY_MS <= MAX_RANGE_DAYS
  ) {
    dates = { from, to };
  } else {
    dates = presetRange(defaultPreset, today);
  }

  return {
    ...dates,
    preset: presetFor(dates.from, dates.to, today, presets),
    ...(vehicle !== undefined ? { vehicle } : {}),
  };
}

/** The query string for a range, for links and the filter's router.push. */
export function rangeQuery(range: { from: string; to: string; vehicle?: string }): string {
  const params = new URLSearchParams({ from: range.from, to: range.to });
  if (range.vehicle !== undefined) params.set('vehicle', range.vehicle);
  return params.toString();
}

/** Today's date in the fleet's time zone, YYYY-MM-DD. */
export function romeToday(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Europe/Rome' });
}
