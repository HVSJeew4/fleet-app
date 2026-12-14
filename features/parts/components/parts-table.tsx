'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';
import type { PartRow } from '@/lib/db';

import { StockStatusBadge, stockStatus } from '@/features/shared/status-badge';

import { PART_CATEGORIES } from '../schema';
import { formatEur, formatQty } from './format';

/**
 * The parts catalogue, as a table.
 *
 * Change 003-parts-stock-ledger / T7. Spec FR-1, NFR-3.
 *
 * Same shape as the vehicle table: the whole catalogue is in the page
 * (queries.ts caps it at PARTS_LIST_LIMIT), so search, filters and sorting run
 * in the browser. The stock figure and the minimum are read, never derived;
 * the status is a comparison of the two, not a sum.
 */

const ALL = '__all__';

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    text: sortFn_text,
  },
  columnMeta: {} as { numeric?: boolean },
});

const helper = createColumnHelper<typeof features, PartRow>();

const STATUS_RANK = { out: 0, low: 1, ok: 2 } as const;

const columns = helper.columns([
  helper.accessor('name', {
    header: strings.parts.columns.name,
    cell: ({ row }) => (
      <Link
        href={`/app/parts/${row.original.id}` as Route}
        className="font-medium underline-offset-4 hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  }),
  helper.accessor((p) => p.part_no ?? '', {
    id: 'part_no',
    header: strings.parts.columns.partNo,
    cell: ({ row }) => row.original.part_no ?? '—',
  }),
  helper.accessor('category', {
    header: strings.parts.columns.category,
    cell: ({ row }) => strings.parts.categories[row.original.category],
  }),
  helper.accessor('qty_in_stock', {
    header: strings.parts.columns.stock,
    cell: ({ row }) => `${formatQty(row.original.qty_in_stock)} ${row.original.unit}`,
    meta: { numeric: true },
  }),
  helper.accessor('min_stock', {
    header: strings.parts.columns.minStock,
    cell: ({ row }) => formatQty(row.original.min_stock),
    meta: { numeric: true },
  }),
  helper.accessor('unit_cost', {
    header: strings.parts.columns.unitCost,
    cell: ({ row }) => formatEur(row.original.unit_cost),
    meta: { numeric: true },
  }),
  helper.accessor((p) => p.supplier ?? '', {
    id: 'supplier',
    header: strings.parts.columns.supplier,
    cell: ({ row }) => row.original.supplier ?? '—',
  }),
  // Sorted worst first: out, low, ok.
  helper.accessor((p) => STATUS_RANK[stockStatus(p.qty_in_stock, p.min_stock)], {
    id: 'status',
    header: strings.parts.columns.status,
    cell: ({ row }) => (
      <StockStatusBadge qty={row.original.qty_in_stock} min={row.original.min_stock} />
    ),
  }),
]);

export function PartsTable({ parts, total }: { parts: PartRow[]; total: number }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>(ALL);
  const [lowOnly, setLowOnly] = useState(false);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();

    return parts.filter((p) => {
      if (category !== ALL && p.category !== category) return false;
      // Below the minimum, which includes out of stock (AC-16).
      if (lowOnly && !(p.qty_in_stock < p.min_stock)) return false;
      if (needle === '') return true;

      return [p.name, p.part_no]
        .filter((f): f is string => f !== null)
        .some((f) => f.toLowerCase().includes(needle));
    });
  }, [parts, search, category, lowOnly]);

  const table = useTable({
    features,
    columns,
    data: rows,
    initialState: { sorting: [{ id: 'name', desc: false }] },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={strings.parts.searchPlaceholder}
          className="sm:max-w-xs"
          aria-label={strings.parts.searchPlaceholder}
        />

        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="sm:w-44" aria-label={strings.parts.columns.category}>
            <SelectValue placeholder={strings.parts.columns.category} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{strings.parts.allCategories}</SelectItem>
            {PART_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {strings.parts.categories[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          type="button"
          variant={lowOnly ? 'default' : 'outline'}
          aria-pressed={lowOnly}
          onClick={() => setLowOnly((v) => !v)}
          data-testid="parts-low-stock-toggle"
        >
          {strings.parts.lowStockOnly}
        </Button>

        <span className="text-sm text-muted-foreground sm:ml-auto" data-testid="parts-count">
          {strings.parts.countOfTotal
            .replace('{count}', String(rows.length))
            .replace('{total}', String(parts.length))}
        </span>
      </div>

      {total > parts.length ? (
        <p className="text-sm text-muted-foreground">
          {strings.parts.listCapped.replace('{count}', String(parts.length))}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead key={header.id} className="whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => header.column.toggleSorting()}
                        className="flex items-center gap-1 font-medium"
                      >
                        {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                        {sorted === 'asc' ? (
                          <ArrowUp className="size-3.5" aria-hidden />
                        ) : sorted === 'desc' ? (
                          <ArrowDown className="size-3.5" aria-hidden />
                        ) : (
                          <ChevronsUpDown className="size-3.5 opacity-40" aria-hidden />
                        )}
                      </button>
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow data-testid="parts-empty">
                <TableCell
                  colSpan={columns.length}
                  className="py-8 text-center text-muted-foreground"
                >
                  {parts.length === 0 ? strings.parts.empty : strings.parts.noMatch}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-testid="parts-row">
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cn(
                        'whitespace-nowrap',
                        cell.column.columnDef.meta?.numeric === true &&
                          'text-right tabular-nums'
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
