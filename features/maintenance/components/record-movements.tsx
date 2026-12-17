import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Section } from '@/features/shared/section';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { formatEur, formatQty } from '@/features/parts/components/format';

import { MAINTENANCE_LIST_PAGE_SIZE, recordMovements } from '../queries';

/**
 * The stock movements one maintenance record caused, reversals included.
 *
 * Change 004-maintenance-records / T6. Spec FR-2, FR-14.
 *
 * Read from the ledger, never re-derived: the database writes these when the
 * record's lines are saved, edited or deleted.
 */
export async function RecordMovements({
  recordId,
  partNames,
}: {
  recordId: string;
  /** Part id to display name, from the record's lines. */
  partNames: Record<string, string>;
}) {
  const result = await recordMovements(recordId);

  return (
    <Section
      title={strings.maintenance.detail.movements}
      result={result}
      limit={MAINTENANCE_LIST_PAGE_SIZE}
      emptyMessage={strings.maintenance.detail.movementsEmpty}
    >
      {(rows) => (
        <div className="overflow-x-auto">
          <Table data-testid="maintenance-movements">
            <TableHeader>
              <TableRow>
                <TableHead>{strings.parts.movement.at}</TableHead>
                <TableHead>{strings.maintenance.form.part}</TableHead>
                <TableHead>{strings.parts.movement.type}</TableHead>
                <TableHead>{strings.parts.movement.source}</TableHead>
                <TableHead className="text-right">{strings.parts.movement.quantity}</TableHead>
                <TableHead className="text-right">{strings.parts.movement.unitCost}</TableHead>
                <TableHead>{strings.parts.movement.author}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => (
                <TableRow
                  key={m.id}
                  data-testid="movement-row"
                  data-movement-type={m.movement_type}
                  data-movement-source={m.source}
                >
                  <TableCell className="whitespace-nowrap">{formatDate(m.at)}</TableCell>
                  <TableCell className="whitespace-nowrap">{partNames[m.part_id] ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {strings.parts.movement.types[m.movement_type]}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {strings.parts.movement.sources[m.source]}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatQty(m.quantity)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatEur(m.unit_cost)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    <span data-testid="movement-author">
                      {strings.common.by(m.author ?? strings.common.unknownUser)}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Section>
  );
}
