import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { Route } from 'next';
import { notFound } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CONSOLE_ROLES, PARTS_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { SectionSkeleton } from '@/features/shared/section';
import { StockStatusBadge } from '@/features/shared/status-badge';
import { formatEur, formatQty } from '@/features/parts/components/format';
import { MovementList } from '@/features/parts/components/movement-list';
import { StockInDialog } from '@/features/parts/components/stock-in-dialog';
import { StocktakeDialog } from '@/features/parts/components/stocktake-dialog';
import { UsageList } from '@/features/parts/components/usage-list';
import { getPart } from '@/features/parts/queries';

export const metadata: Metadata = { title: strings.parts.title };

/**
 * One part: its fields, its stock, its ledger and where it was used.
 *
 * Change 003-parts-stock-ledger / T8. Spec FR-14.
 *
 * Write controls are hidden from the Owner (presentation only -- the actions
 * and RLS refuse regardless). The two history sections stream in under their
 * own Suspense boundaries, as on the vehicle page.
 */
export default async function PartDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(CONSOLE_ROLES);
  const { id } = await params;

  const part = await getPart(id);
  if (part === null) notFound();

  const mayWrite = PARTS_WRITE_ROLES.includes(user.profile.role);

  const facts: { label: string; value: string }[] = [
    { label: strings.parts.form.partNo, value: part.part_no ?? '—' },
    { label: strings.parts.form.category, value: strings.parts.categories[part.category] },
    { label: strings.parts.detail.minStock, value: `${formatQty(part.min_stock)} ${part.unit}` },
    { label: strings.parts.detail.unitCost, value: formatEur(part.unit_cost) },
    { label: strings.parts.detail.supplier, value: part.supplier ?? '—' },
    {
      label: strings.parts.detail.compatible,
      value:
        part.compatible_vehicle_types.length === 0
          ? '—'
          : part.compatible_vehicle_types.join(', '),
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{part.name}</h1>
          <div className="mt-2 flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{strings.parts.detail.stock}</span>
            <span className="text-2xl font-semibold tabular-nums" data-testid="part-stock">
              {formatQty(part.qty_in_stock)}
            </span>
            <span className="text-sm text-muted-foreground">{part.unit}</span>
            <StockStatusBadge qty={part.qty_in_stock} min={part.min_stock} />
          </div>
        </div>

        {mayWrite ? (
          <div className="flex flex-wrap items-start gap-2">
            <StockInDialog part={part} />
            <StocktakeDialog part={part} />
            <Button asChild variant="outline">
              <Link href={`/app/parts/${part.id}/edit` as Route} data-testid="part-edit">
                {strings.parts.editPart}
              </Link>
            </Button>
          </div>
        ) : null}
      </div>

      <Card className="py-4">
        <CardContent className="px-4">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd className="font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Suspense fallback={<SectionSkeleton title={strings.parts.detail.movements} />}>
          <MovementList partId={part.id} unit={part.unit} />
        </Suspense>

        <Suspense fallback={<SectionSkeleton title={strings.parts.detail.usage} />}>
          <UsageList partId={part.id} unit={part.unit} />
        </Suspense>
      </div>
    </div>
  );
}
