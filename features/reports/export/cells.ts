/**
 * Typed cells shared by the CSV and XLSX writers.
 *
 * Change 009-list-reports-export / T3. Spec FR-10 … FR-12. Design D8.
 *
 * A report becomes a matrix of these first: the header row, the data rows, the
 * totals row. Each writer then decides how a number, a date or a timestamp is
 * spelled, and the two files cannot disagree on what is in them.
 */

export type Cell =
  | { t: 'n'; v: number }
  /** A calendar date, YYYY-MM-DD. */
  | { t: 'd'; v: string }
  /** An instant (ISO string), shown at its Rome wall time. */
  | { t: 'dt'; v: string }
  | { t: 's'; v: string }
  | null;

/**
 * Spreadsheet formula injection (spec FR-11): a text cell that starts with one
 * of these is read as a formula by Excel, LibreOffice and Sheets. Drivers type
 * free text (issue descriptions, locations), so every text cell goes through
 * this. Numbers never do: -12 is a number, not an attack.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export function escapeFormula(text: string): string {
  return FORMULA_START.test(text) ? `'${text}` : text;
}

const romeParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Rome',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** An instant's Rome wall time as [y, m, d, h, min]; null for an invalid date. */
export function romeWallTime(iso: string): [number, number, number, number, number] | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts: Record<string, number> = {};
  for (const p of romeParts.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return [parts.year ?? 0, parts.month ?? 0, parts.day ?? 0, parts.hour ?? 0, parts.minute ?? 0];
}

/** 'YYYY-MM-DD HH:mm' in Rome. */
export function formatRomeStamp(iso: string): string {
  const w = romeWallTime(iso);
  if (w === null) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${w[0]}-${pad(w[1])}-${pad(w[2])} ${pad(w[3])}:${pad(w[4])}`;
}
