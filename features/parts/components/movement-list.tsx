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

import { PARTS_PAGE_SIZE, partMovements } from '../queries';
import { formatEur, formatQty } from './format';

/**
 * A part's stock ledger, newest first.
 *
 * Change 003-parts-stock-ledger / T7. Spec FR-14.
 *
 * Quantities are stored unsigned; the movement type says which way they went,
 * and the database applies the sign (movement_sign in migration 0014). This
 * list shows the type rather than re-deriving a sign.
 *
 * Change 004 / T5 (003 FR-14 follow-up): each row says who made it, "by
 * <name>", or "by Unknown" when the name is not available.
 */
export async function MovementList({ partId, unit }: { partId: string; unit: string }) {
  const result = await partMovements(partId);

  return (
    <Section
      title={strings.parts.detail.movements}
      result={result}
      limit={PARTS_PAGE_SIZE}
      emptyMessage={strings.parts.detail.movementsEmpty}
    >
      {(rows) => (
        <div className="overflow-x-auto">
          <Table data-testid="movement-list">
            <TableHeader>
              <TableRow>
                <TableHead>{strings.parts.movement.at}</TableHead>
                <TableHead>{strings.parts.movement.type}</TableHead>
                <TableHead>{strings.parts.movement.source}</TableHead>
                <TableHead className="text-right">{strings.parts.movement.quantity}</TableHead>
                <TableHead className="text-right">{strings.parts.movement.unitCost}</TableHead>
                <TableHead>{strings.parts.movement.note}</TableHead>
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
                  <TableCell className="whitespace-nowrap">
                    {strings.parts.movement.types[m.movement_type]}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {strings.parts.movement.sources[m.source]}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatQty(m.quantity)} {unit}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatEur(m.unit_cost)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {m.supplier ?? m.reason ?? '—'}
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
