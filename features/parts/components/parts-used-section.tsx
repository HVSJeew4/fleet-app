import { Section } from '@/features/shared/section';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { PARTS_PAGE_SIZE, recentPartsUsed } from '../queries';

/**
 * Parts fitted to one vehicle.
 *
 * Change 002-vehicles-documents-detail / T14. Spec FR-23.
 */
export async function PartsUsedSection({ vehicleId }: { vehicleId: string }) {
  const result = await recentPartsUsed(vehicleId);

  return (
    <Section
      title={strings.vehicles.detail.parts}
      result={result}
      limit={PARTS_PAGE_SIZE}
      emptyMessage="No parts recorded against this vehicle."
    >
      {(rows) => (
        <ul className="divide-y text-sm">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
              <span className="w-24 shrink-0 text-muted-foreground">
                {formatDate(p.maintenance_records?.date)}
              </span>
              <span className="font-medium">{p.parts?.name ?? '—'}</span>
              {p.parts?.part_no === null || p.parts?.part_no === undefined ? null : (
                <span className="text-xs text-muted-foreground">{p.parts.part_no}</span>
              )}
              <span className="ml-auto tabular-nums">
                {p.quantity} {p.parts?.unit ?? ''}
              </span>
              <span className="w-24 text-right tabular-nums">
                {strings.common.currency}
                {(p.quantity * p.unit_cost).toLocaleString('en-GB', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
