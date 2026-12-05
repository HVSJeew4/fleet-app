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
import type { VehicleStatus, VehicleSummaryRow } from '@/lib/db';

import { AlertLevelBadge, VehicleStatusBadge } from '@/features/shared/status-badge';

/**
 * The fleet, as a table.
 *
 * Change 002-vehicles-documents-detail / T9. Spec FR-01, FR-02, FR-03, FR-05.
 *
 * Filtering, searching and sorting all happen in the browser rather than on
 * the server. The fleet is about fifty trucks (BRD 2) and `v_vehicle_summary`
 * is one row each, so the whole list is already in the page; a round trip per
 * keystroke would be slower and would buy nothing. The note in queries.ts says
 * where to change that if the fleet ever outgrows it.
 *
 * CLAUDE.md UI rules: "Console: dense tables, filters, vehicle detail page as
 * the hub." Every row links to that hub.
 */

const ALL = '__all__';

// Table v9 wants its features and columns stable, outside the component: a new
// object each render invalidates the row models every render.
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  // v9 resolves a sort function by name from the column's value type --
  // 'alphanumeric' for text, 'basic' for numbers -- so every name the table
  // can reach has to be registered here. With only `basic` registered the
  // table still sorted correctly (v9 falls back), but every text column
  // logged `sortFn 'alphanumeric' (auto) ... is not registered` to the
  // browser console on each render. Registering them makes the fallback
  // deliberate rather than incidental, and leaves the console clean enough
  // that a real warning is visible in it.
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    text: sortFn_text,
  },
  columnMeta: {} as { numeric?: boolean },
});

const helper = createColumnHelper<typeof features, VehicleSummaryRow>();

function formatNumber(value: number | null, fractionDigits = 0): string {
  if (value === null) return '—';
  return value.toLocaleString('en-GB', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

const columns = helper.columns([
  helper.accessor('registration_no', {
    header: strings.vehicles.fields.registrationNo,
    cell: ({ row }) => (
      <Link
        href={`/app/vehicles/${row.original.vehicle_id ?? ''}` as Route}
        className="font-medium underline-offset-4 hover:underline"
      >
        {row.original.registration_no}
      </Link>
    ),
  }),
  helper.accessor((v) => `${v.make ?? ''} ${v.model ?? ''}`.trim(), {
    id: 'vehicle',
    header: strings.vehicles.fields.make,
  }),
  helper.accessor('vehicle_type', {
    header: strings.vehicles.fields.vehicleType,
  }),
  helper.accessor('status', {
    header: strings.vehicles.fields.status,
    cell: ({ row }) => <VehicleStatusBadge status={row.original.status as VehicleStatus} />,
  }),
  helper.accessor('current_odometer_km', {
    header: strings.vehicles.fields.currentOdometerKm,
    cell: ({ row }) => formatNumber(row.original.current_odometer_km),
    meta: { numeric: true },
  }),
  helper.accessor('open_issue_count', {
    header: strings.vehicles.detail.openIssues,
    cell: ({ row }) => formatNumber(row.original.open_issue_count),
    meta: { numeric: true },
  }),
  // Sorted on worst_alert_rank, displayed as worst_alert_level. The rank is
  // fn_alert_level_rank's, computed in the view (migration 0011): severity
  // order has one definition and it is not in this file. Null sorts below
  // 'ok', because "nothing has looked" is unknown rather than best (D4).
  helper.accessor((v) => v.worst_alert_rank ?? -1, {
    id: 'worst_alert_level',
    header: strings.vehicles.detail.openAlerts,
    cell: ({ row }) => (
      // Decision D4: a null level is grey and says "not evaluated yet". The
      // count beside it is the count of OPEN alerts, which is zero both when
      // all is well and when nothing has looked — the badge is what tells
      // those two apart.
      <div className="flex items-center gap-2">
        <AlertLevelBadge level={row.original.worst_alert_level} />
        {(row.original.open_alert_count ?? 0) > 0 ? (
          <span className="text-xs text-muted-foreground">{row.original.open_alert_count}</span>
        ) : null}
      </div>
    ),
  }),
  helper.accessor('cost_per_km', {
    header: `${strings.vehicles.detail.costPerKm} (${strings.common.currency})`,
    cell: ({ row }) => formatNumber(row.original.cost_per_km, 2),
    meta: { numeric: true },
  }),
]);

export function VehicleTable({ vehicles }: { vehicles: VehicleSummaryRow[] }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>(ALL);
  const [type, setType] = useState<string>(ALL);

  const types = useMemo(() => {
    const set = new Set<string>();
    for (const v of vehicles) {
      if (v.vehicle_type !== null && v.vehicle_type !== '') set.add(v.vehicle_type);
    }
    return [...set].sort();
  }, [vehicles]);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();

    return vehicles.filter((v) => {
      if (status !== ALL && v.status !== status) return false;
      if (type !== ALL && v.vehicle_type !== type) return false;
      if (needle === '') return true;

      // Spec FR-02: the four things someone actually knows about a truck when
      // they go looking for it.
      return [v.registration_no, v.make, v.model, v.vehicle_type]
        .filter((f): f is string => f !== null)
        .some((f) => f.toLowerCase().includes(needle));
    });
  }, [vehicles, search, status, type]);

  const table = useTable({
    features,
    columns,
    data: rows,
    initialState: { sorting: [{ id: 'registration_no', desc: false }] },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={strings.vehicles.search}
          className="sm:max-w-xs"
          aria-label={strings.vehicles.search}
        />

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-44" aria-label={strings.vehicles.filterStatus}>
            <SelectValue placeholder={strings.vehicles.filterStatus} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{strings.vehicles.filterAll}</SelectItem>
            {(['active', 'on_trip', 'in_maintenance', 'broken_down', 'inactive'] as const).map(
              (s) => (
                <SelectItem key={s} value={s}>
                  {strings.vehicleStatus[s]}
                </SelectItem>
              )
            )}
          </SelectContent>
        </Select>

        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="sm:w-44" aria-label={strings.vehicles.filterType}>
            <SelectValue placeholder={strings.vehicles.filterType} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{strings.vehicles.filterAll}</SelectItem>
            {types.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <span className="text-sm text-muted-foreground sm:ml-auto">
          {rows.length} / {vehicles.length}
        </span>
      </div>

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
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="py-8 text-center text-muted-foreground"
                >
                  {vehicles.length === 0
                    ? strings.vehicles.empty
                    : strings.vehicles.emptyFiltered}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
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
