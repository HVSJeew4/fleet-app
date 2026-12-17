import { strings } from '@/lib/strings';

/**
 * The "N of TOTAL" line for a bounded history section, or null when the
 * section shows every row there is.
 *
 * Change 003-parts-stock-ledger / T3. Spec FR-15 (closes 002 AC-9).
 */
export function partialTotal(total: number, shown: number): string | null {
  if (total <= shown) return null;
  return strings.vehicles.detail.showingLatest
    .replace('{count}', String(shown))
    .replace('{total}', String(total));
}
