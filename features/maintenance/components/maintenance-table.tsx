'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { serviceTypeLabel } from '@/lib/domain/service-type';
import { strings } from '@/lib/strings';
import { cn, formatDate } from '@/lib/utils';

import { formatEur } from '@/features/parts/components/format';

import type { MaintenanceListRow } from '../queries';
import { MAINTENANCE_CATEGORIES, RECORD_TYPES, type MaintenanceFilters } from '../schema';

/**
 * The fleet's maintenance records, one page at a time.
 *
 * Change 004-maintenance-records / T6. Spec FR-1.
 *
 * Unlike the parts table, filtering and paging run in the query (FR-MNT-05):
 * every filter lives in the URL, and changing one navigates, so the server page
 * re-reads with the new filters. Nothing here sorts or totals rows.
 */

const ALL = '__all__';
const BASE_PATH = '/app/maintenance';

export interface VehicleOption {
  id: string;
  registration_no: string;
}

type FilterKey = Exclude<keyof MaintenanceFilters, 'page'>;

const features = tableFeatures({
  columnMeta: {} as { numeric?: boolean },
});

const helper = createColumnHelper<typeof features, MaintenanceListRow>();

const columns = helper.columns([
  helper.accessor('date', {
    header: strings.maintenance.columns.date,
    cell: ({ row }) => (
      <Link
        href={`${BASE_PATH}/${row.original.id}` as Route}
        className="font-medium underline-offset-4 hover:underline"
      >
        {formatDate(row.original.date)}
      </Link>
    ),
  }),
  helper.accessor((r) => r.registration_no ?? '', {
    id: 'vehicle',
    header: strings.maintenance.columns.vehicle,
    cell: ({ row }) => row.original.registration_no ?? '—',
  }),
  helper.accessor('record_type', {
    header: strings.maintenance.columns.type,
    cell: ({ row }) => strings.maintenance.recordTypes[row.original.record_type],
  }),
  helper.accessor('category', {
    header: strings.maintenance.columns.category,
    cell: ({ row }) => strings.parts.categories[row.original.category],
  }),
  helper.accessor((r) => r.work_done ?? r.problem ?? r.service_type ?? '', {
    id: 'summary',
    header: strings.maintenance.columns.summary,
    cell: ({ row }) => (
      <span className="block max-w-md truncate">
        {row.original.work_done ??
          row.original.problem ??
          (row.original.service_type === null ? '—' : serviceTypeLabel(row.original.service_type))}
      </span>
    ),
  }),
  helper.accessor('performed_by', {
    header: strings.maintenance.columns.performedBy,
    cell: ({ row }) =>
      [strings.maintenance.performedBy[row.original.performed_by], row.original.garage_name]
        .filter((v): v is string => v !== null && v !== '')
        .join(' · '),
  }),
  helper.accessor('total_cost', {
    header: strings.maintenance.columns.totalCost,
    cell: ({ row }) => formatEur(row.original.total_cost),
    meta: { numeric: true },
  }),
]);

/** The list URL for a set of filters; blank values are left out. */
function hrefFor(filters: Partial<Record<keyof MaintenanceFilters, string | number>>): Route {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === '') continue;
    if (key === 'page' && value === 1) continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return (query === '' ? BASE_PATH : `${BASE_PATH}?${query}`) as Route;
}

function text(value: string | number | undefined): string {
  return value === undefined ? '' : String(value);
}

export function MaintenanceTable({
  rows,
  total,
  filters,
  pageSize,
  vehicles,
}: {
  rows: MaintenanceListRow[];
  total: number;
  filters: MaintenanceFilters;
  pageSize: number;
  vehicles: VehicleOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // The free-entry filters apply on "Apply"; the selects apply at once.
  const [from, setFrom] = useState(text(filters.from));
  const [to, setTo] = useState(text(filters.to));
  const [min, setMin] = useState(text(filters.min));
  const [max, setMax] = useState(text(filters.max));

  const current: Record<FilterKey, string> = {
    vehicle: text(filters.vehicle),
    from: text(filters.from),
    to: text(filters.to),
    category: text(filters.category),
    type: text(filters.type),
    min: text(filters.min),
    max: text(filters.max),
  };

  function go(next: Partial<Record<FilterKey, string>>) {
    // Any filter change starts again from the first page.
    startTransition(() => router.push(hrefFor({ ...current, ...next })));
  }

  function selectValue(key: 'vehicle' | 'category' | 'type') {
    return current[key] === '' ? ALL : current[key];
  }

  function onSelect(key: 'vehicle' | 'category' | 'type') {
    return (value: string) => go({ [key]: value === ALL ? '' : value });
  }

  const table = useTable({ features, columns, data: rows });

  const firstPage = filters.page <= 1;
  const lastPage = filters.page * pageSize >= total;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Select value={selectValue('vehicle')} onValueChange={onSelect('vehicle')}>
          <SelectTrigger className="w-44" aria-label={strings.maintenance.filters.vehicle}>
            <SelectValue placeholder={strings.maintenance.filters.vehicle} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{strings.maintenance.filters.allVehicles}</SelectItem>
            {vehicles.map((v) => (
              <SelectItem key={v.id} value={v.id}>
                {v.registration_no}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectValue('type')} onValueChange={onSelect('type')}>
          <SelectTrigger className="w-36" aria-label={strings.maintenance.filters.type}>
            <SelectValue placeholder={strings.maintenance.filters.type} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{strings.maintenance.filters.allTypes}</SelectItem>
            {RECORD_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {strings.maintenance.recordTypes[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectValue('category')} onValueChange={onSelect('category')}>
          <SelectTrigger className="w-44" aria-label={strings.maintenance.filters.category}>
            <SelectValue placeholder={strings.maintenance.filters.category} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{strings.maintenance.filters.allCategories}</SelectItem>
            {MAINTENANCE_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {strings.parts.categories[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            go({ from, to, min, max });
          }}
        >
          <div className="flex flex-col gap-1">
            <Label htmlFor="maintenance-filter-from" className="text-xs text-muted-foreground">
              {strings.maintenance.filters.from}
            </Label>
            <Input
              id="maintenance-filter-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-40"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="maintenance-filter-to" className="text-xs text-muted-foreground">
              {strings.maintenance.filters.to}
            </Label>
            <Input
              id="maintenance-filter-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-40"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="maintenance-filter-min" className="text-xs text-muted-foreground">
              {strings.maintenance.filters.minCost}
            </Label>
            <Input
              id="maintenance-filter-min"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={min}
              onChange={(e) => setMin(e.target.value)}
              className="w-32"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="maintenance-filter-max" className="text-xs text-muted-foreground">
              {strings.maintenance.filters.maxCost}
            </Label>
            <Input
              id="maintenance-filter-max"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={max}
              onChange={(e) => setMax(e.target.value)}
              className="w-32"
            />
          </div>
          <Button type="submit" variant="outline" disabled={pending}>
            {strings.maintenance.filters.apply}
          </Button>
          <Button asChild variant="ghost">
            <Link href={BASE_PATH as Route}>{strings.maintenance.filters.clear}</Link>
          </Button>
        </form>

        <span className="text-sm text-muted-foreground sm:ml-auto" data-testid="maintenance-count">
          {strings.maintenance.countOfTotal
            .replace('{count}', String(rows.length))
            .replace('{total}', String(total))}
        </span>
      </div>

      <div className={cn('overflow-x-auto rounded-md border', pending && 'opacity-60')}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={cn(
                      'whitespace-nowrap',
                      header.column.columnDef.meta?.numeric === true && 'text-right'
                    )}
                  >
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow data-testid="maintenance-empty">
                <TableCell
                  colSpan={columns.length}
                  className="py-8 text-center text-muted-foreground"
                >
                  {total === 0 && Object.values(current).every((v) => v === '')
                    ? strings.maintenance.empty
                    : strings.maintenance.noMatch}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-testid="maintenance-row"
                  data-record-type={row.original.record_type}
                >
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

      {total > pageSize ? (
        <div className="flex items-center justify-end gap-2">
          {firstPage ? (
            <Button variant="outline" size="sm" disabled>
              {strings.maintenance.filters.previous}
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href={hrefFor({ ...current, page: filters.page - 1 })}>
                {strings.maintenance.filters.previous}
              </Link>
            </Button>
          )}
          {lastPage ? (
            <Button variant="outline" size="sm" disabled>
              {strings.maintenance.filters.next}
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href={hrefFor({ ...current, page: filters.page + 1 })}>
                {strings.maintenance.filters.next}
              </Link>
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
