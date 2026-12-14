import { strings } from '@/lib/strings';

/** Quantities: up to two decimals, because litres and kilos are fractional. */
export function formatQty(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return value.toLocaleString('en-GB', { maximumFractionDigits: 2 });
}

/** Euros, two decimals. */
export function formatEur(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${strings.common.currency}${value.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

