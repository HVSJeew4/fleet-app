import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

/**
 * The line under the vehicle header saying when alerts were last computed.
 * Never empty: a vehicle nothing has evaluated says so.
 *
 * Change 003-parts-stock-ledger / T3. Spec FR-16 (closes 002 AC-10).
 */
export function lastComputedLabel(computedAt: string | null): string {
  if (computedAt === null) return strings.vehicles.detail.alertsNotComputed;
  return `${strings.vehicles.detail.lastComputed}: ${formatDate(computedAt)}`;
}
