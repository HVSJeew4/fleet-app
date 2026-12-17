'use client';

import type { ReactNode } from 'react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { strings } from '@/lib/strings';

import {
  formatCount,
  formatDays,
  formatEur,
  formatEurPerKm,
  formatKm,
  formatL100,
  formatMonth,
} from '@/features/reports/format';

/**
 * The dashboard and vehicle-report charts.
 *
 * Change 008-dashboards-reports / T5. Spec FR-5, FR-6, NFR-3. Design D7.
 *
 * Every chart is a single series, so every mark is `--chart-1` and there is
 * no legend: the title names the series (dataviz: one series → one colour).
 * The fleet-average line is drawn in the muted text ink, not a status colour,
 * because status colours mean good or bad and an average is neither.
 *
 * Formatters cannot cross the server/client boundary, so a chart takes a
 * format *key* and resolves it here.
 *
 * A chart with nothing to show says so (FR-6): an empty axis would read as
 * "zero", which is a claim about the fleet.
 */

const FORMATS = {
  eur: formatEur,
  eurPerKm: formatEurPerKm,
  km: formatKm,
  l100: formatL100,
  days: formatDays,
  count: formatCount,
} as const;

export type FormatKey = keyof typeof FORMATS;

const compact = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });

/** Axis ticks stay short (12k, €45k); the tooltip and the table carry the full value and unit. */
function tick(format: FormatKey): (v: number) => string {
  if (format === 'eur') return (v) => `${strings.common.currency}${compact.format(v)}`;
  if (format === 'eurPerKm') return (v) => `${strings.common.currency}${v.toFixed(2)}`;
  return (v) => compact.format(v);
}

const AXIS_TICK = { fill: 'var(--muted-foreground)', fontSize: 12 };
const TOOLTIP_STYLE = {
  background: 'var(--popover)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  color: 'var(--popover-foreground)',
  fontSize: 12,
};
const TOOLTIP_ITEM = { color: 'var(--popover-foreground)' };

function ChartCard({
  title,
  testId,
  empty,
  children,
  table,
}: {
  title: string;
  testId?: string;
  empty: boolean;
  children: ReactNode;
  table: ReactNode;
}) {
  return (
    <Card className="gap-3 py-4" data-testid={testId}>
      <CardHeader className="gap-0 px-4">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-4">
        {empty ? (
          <p
            className="flex h-40 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground"
            data-testid="chart-no-data"
          >
            {strings.dashboard.noData}
          </p>
        ) : (
          <>
            {children}
            {/* The same numbers as a table: identity never by colour alone, and readable in print. */}
            <details className="mt-2 text-xs text-muted-foreground print:hidden">
              <summary className="cursor-pointer select-none">{strings.dashboard.charts.showTable}</summary>
              <div className="mt-2 max-h-64 overflow-auto">{table}</div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function DataTable({ rows }: { rows: { key: string; label: ReactNode; value: string }[] }) {
  return (
    <table className="w-full text-xs">
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-b border-border last:border-0">
            <td className="py-1 pr-2 text-foreground">{r.label}</td>
            <td className="py-1 text-right tabular-nums text-foreground">{r.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------

export interface MonthPoint {
  month: string;
  value: number | null;
}

/** A value per month: a line for money over time, bars for counts and distance. */
export function MonthTrend({
  title,
  data,
  format,
  kind,
  testId,
}: {
  title: string;
  data: MonthPoint[];
  format: FormatKey;
  kind: 'line' | 'bar';
  testId?: string;
}) {
  const f = FORMATS[format];
  const empty = data.every((d) => d.value === null || d.value === 0);
  const points = data.map((d) => ({ label: formatMonth(d.month), value: d.value }));

  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="var(--border)" />
      <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: 'var(--border)' }} minTickGap={16} />
      <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={56} tickFormatter={tick(format)} />
      <Tooltip
        contentStyle={TOOLTIP_STYLE}
              itemStyle={TOOLTIP_ITEM}
        cursor={kind === 'bar' ? { fill: 'var(--muted)' } : { stroke: 'var(--border)' }}
        formatter={(v) => [f(typeof v === 'number' ? v : null), title]}
      />
    </>
  );

  return (
    <ChartCard
      title={title}
      testId={testId}
      empty={empty}
      table={<DataTable rows={points.map((p) => ({ key: p.label, label: p.label, value: f(p.value) }))} />}
    >
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          {kind === 'line' ? (
            <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              {axes}
              <Line
                type="linear"
                dataKey="value"
                stroke="var(--chart-1)"
                strokeWidth={2}
                dot={{ r: 3, fill: 'var(--chart-1)', strokeWidth: 0 }}
                activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          ) : (
            <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              {axes}
              <Bar dataKey="value" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------

export interface RankedPoint {
  id: string;
  label: string;
  value: number;
}

const RANK_LIMIT = 15;

/**
 * Vehicles ranked by one figure, largest first, top 15. A bar opens the
 * vehicle page (BRD journey 4: "opens a vehicle page to see why").
 */
export function RankedBars({
  title,
  data,
  format,
  reference,
  testId,
}: {
  title: string;
  /** Already filtered to vehicles that have the figure. */
  data: RankedPoint[];
  format: FormatKey;
  /** The fleet average, drawn as a reference line. */
  reference?: number | null;
  testId?: string;
}) {
  const router = useRouter();
  const f = FORMATS[format];
  const rows = [...data].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, RANK_LIMIT);
  const hasReference = reference !== undefined && reference !== null;

  return (
    <ChartCard
      title={title}
      testId={testId}
      empty={rows.length === 0}
      table={
        <DataTable
          rows={rows.map((r) => ({
            key: r.id,
            label: (
              <Link href={`/app/vehicles/${r.id}` as Route} className="underline-offset-2 hover:underline">
                {r.label}
              </Link>
            ),
            value: f(r.value),
          }))}
        />
      }
    >
      <div style={{ height: rows.length * 26 + (hasReference ? 48 : 32) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: hasReference ? 16 : 0, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis
              type="number"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              tickFormatter={tick(format)}
            />
            <YAxis
              type="category"
              dataKey="label"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              width={84}
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              itemStyle={TOOLTIP_ITEM}
              cursor={{ fill: 'var(--muted)' }}
              formatter={(v) => [f(typeof v === 'number' ? v : null), title]}
            />
            {hasReference ? (
              <ReferenceLine
                x={reference}
                stroke="var(--muted-foreground)"
                strokeDasharray="4 3"
                label={{
                  value: `${strings.dashboard.charts.fleetAverage} ${f(reference)}`,
                  position: 'top',
                  fill: 'var(--muted-foreground)',
                  fontSize: 11,
                }}
              />
            ) : null}
            <Bar
              dataKey="value"
              fill="var(--chart-1)"
              radius={[0, 4, 4, 0]}
              maxBarSize={18}
              cursor="pointer"
              isAnimationActive={false}
              onClick={(_entry, index) => {
                const row = rows[index];
                if (row !== undefined) router.push(`/app/vehicles/${row.id}` as Route);
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------

export interface SharePoint {
  label: string;
  cost: number;
  count: number;
}

/** Cost split by a category, with the record count beside it. Bars, not a pie: easier to compare. */
export function ShareBars({ title, data, testId }: { title: string; data: SharePoint[]; testId?: string }) {
  const empty = data.every((d) => d.count === 0);
  const c = strings.dashboard.charts;

  return (
    <ChartCard
      title={title}
      testId={testId}
      empty={empty}
      table={
        <DataTable
          rows={data.map((d) => ({
            key: d.label,
            label: d.label,
            value: `${formatEur(d.cost)} · ${formatCount(d.count)} ${c.count.toLowerCase()}`,
          }))}
        />
      }
    >
      <div style={{ height: data.length * 30 + 32 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis type="number" tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={tick('eur')} />
            <YAxis type="category" dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: 'var(--border)' }} width={120} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              itemStyle={TOOLTIP_ITEM}
              cursor={{ fill: 'var(--muted)' }}
              formatter={(v, _name, item) => {
                const count = (item.payload as SharePoint | undefined)?.count ?? 0;
                return [`${formatEur(typeof v === 'number' ? v : null)} (${formatCount(count)} ${c.count.toLowerCase()})`, c.cost];
              }}
            />
            <Bar dataKey="cost" fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
