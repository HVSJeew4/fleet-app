import { strings } from '@/lib/strings';

/**
 * Number formatting for the dashboard and reports.
 *
 * Change 008-dashboards-reports / T4. Spec FR-6, FR-10, AC-10. Design D6.
 *
 * Null means "no figure" (no distance, no fuel) and renders as "—", never 0:
 * a zero consumption would read as a perfect truck. Every figure is computed
 * in SQL; these only format.
 */

const DASH = '—';

type Num = number | null | undefined;

const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** €1,234 — whole euros; a dashboard is read at a glance. */
export function formatEur(value: Num): string {
  if (value === null || value === undefined) return DASH;
  const sign = value < 0 ? '-' : '';
  return `${sign}${strings.common.currency}${whole.format(Math.abs(value))}`;
}

/** €0.035/km — three decimals, because maintenance per km is a few cents. */
export function formatEurPerKm(value: Num): string {
  if (value === null || value === undefined) return DASH;
  return `${strings.common.currency}${value.toFixed(3)}${strings.reports.units.perKm}`;
}

/** 12,345 km */
export function formatKm(value: Num): string {
  if (value === null || value === undefined) return DASH;
  return `${whole.format(value)} ${strings.reports.units.km}`;
}

/** 32.7 l/100 km */
export function formatL100(value: Num): string {
  if (value === null || value === undefined) return DASH;
  return `${oneDecimal.format(value)} ${strings.reports.units.l100}`;
}

/** 3.5 d — downtime days. */
export function formatDays(value: Num): string {
  if (value === null || value === undefined) return DASH;
  return strings.reports.units.days(oneDecimal.format(value));
}

/** 1,234 */
export function formatCount(value: Num): string {
  if (value === null || value === undefined) return DASH;
  return whole.format(value);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-01' → 'Jan 2026'. Anything else is returned unchanged. */
export function formatMonth(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (match === null) return month;
  const index = Number(match[2]) - 1;
  return index >= 0 && index < 12 ? `${MONTHS[index]} ${match[1]}` : month;
}

/** '2026-01-05' → '5 Jan 2026'. */
export function formatDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match === null) return date;
  const index = Number(match[2]) - 1;
  if (index < 0 || index > 11) return date;
  return `${Number(match[3])} ${MONTHS[index]} ${match[1]}`;
}

/** '1 Jan 2026 – 16 Dec 2026' */
export function formatRange(range: { from: string; to: string }): string {
  return `${formatDate(range.from)} – ${formatDate(range.to)}`;
}
