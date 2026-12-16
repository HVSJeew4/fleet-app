import type { Route } from 'next';
import Link from 'next/link';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { strings } from '@/lib/strings';

import { StockStatusBadge } from '@/features/shared/status-badge';
import { formatQty } from '@/features/parts/components/format';

import type { Dashboard } from '../schema';

/** Parts below their minimum, worst ratio first (FR-2, FR-5). Each opens the part. */
export function LowStockTable({ stock }: { stock: Dashboard['stock'] }) {
  const s = strings.dashboard.lowStock;
  const more = stock.low_count - stock.low_items.length;

  return (
    <Card className="gap-3 py-4" data-testid="low-stock-table">
      <CardHeader className="gap-0 px-4">
        <CardTitle className="text-sm font-medium">
          {s.title} · {strings.dashboard.now}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4">
        {stock.low_items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{s.empty}</p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{s.part}</TableHead>
                  <TableHead>{s.partNo}</TableHead>
                  <TableHead className="text-right">{s.qty}</TableHead>
                  <TableHead className="text-right">{s.min}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {stock.low_items.map((p) => (
                  <TableRow key={p.part_id}>
                    <TableCell>
                      <Link
                        href={`/app/parts/${p.part_id}` as Route}
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {p.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{p.part_no ?? '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatQty(p.qty)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatQty(p.min)}</TableCell>
                    <TableCell className="text-right">
                      <StockStatusBadge qty={p.qty} min={p.min} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {more > 0 ? <p className="mt-2 text-xs text-muted-foreground">{s.more(more)}</p> : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
