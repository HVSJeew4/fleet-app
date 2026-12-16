import type { ReactNode } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';

import {
  formatCount,
  formatEur,
  formatEurPerKm,
  formatKm,
  formatL100,
} from '@/features/reports/format';

import type { Dashboard } from '../schema';

/**
 * The KPI row (FR-5). Status and alert counts are "now"; the money and
 * distance tiles are for the range. Status colours appear only where the
 * number is a state (broken down, overdue), always beside its label.
 */

function Tile({
  label,
  testId,
  children,
  note,
}: {
  label: string;
  testId: string;
  children: ReactNode;
  note?: ReactNode;
}) {
  return (
    <Card className="gap-0 py-3" data-testid={testId}>
      <CardContent className="px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="mt-1 text-xl font-semibold tabular-nums tracking-tight">{children}</div>
        {note !== undefined ? <p className="mt-0.5 text-xs text-muted-foreground">{note}</p> : null}
      </CardContent>
    </Card>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="flex flex-col">
      <span className={cn('text-xl font-semibold tabular-nums', value > 0 ? tone : undefined)}>
        {formatCount(value)}
      </span>
      <span className="text-xs font-normal text-muted-foreground">{label}</span>
    </div>
  );
}

export function KpiCards({ data }: { data: Dashboard }) {
  const k = strings.dashboard.kpi;
  const { status, alerts, totals, stock } = data;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Tile label={`${k.vehicles} · ${strings.dashboard.now}`} testId="kpi-vehicles">
        <div className="flex gap-5">
          <Count label={k.active} value={status.active} />
          <Count label={k.onTrip} value={status.on_trip} />
          <Count label={k.inMaintenance} value={status.in_maintenance} tone="text-status-upcoming" />
          <Count label={k.brokenDown} value={status.broken_down} tone="text-status-overdue" />
        </div>
      </Tile>

      <Tile label={`${k.alerts} · ${strings.dashboard.now}`} testId="kpi-alerts">
        <div className="flex gap-5">
          <Count label={k.upcoming} value={alerts.service.upcoming + alerts.document.upcoming} tone="text-status-upcoming" />
          <Count label={k.due} value={alerts.service.due + alerts.document.due} tone="text-status-due" />
          <Count
            label={k.overdue}
            value={alerts.service.overdue + alerts.document.expired}
            tone="text-status-overdue"
          />
        </div>
      </Tile>

      <Tile label={k.maintenanceCost} testId="kpi-maintenance-cost" note={`${k.fuelCost} ${formatEur(totals.fuel_cost)}`}>
        {formatEur(totals.maintenance_cost)}
      </Tile>

      <Tile label={k.distance} testId="kpi-distance" note={`${k.costPerKm} ${formatEurPerKm(totals.cost_per_km)}`}>
        {formatKm(totals.distance_km)}
      </Tile>

      <Tile label={k.consumption} testId="kpi-consumption">
        {formatL100(totals.litres_per_100km)}
      </Tile>

      <Tile label={`${k.stockValue} · ${strings.dashboard.now}`} testId="kpi-stock" note={k.lowStock(stock.low_count)}>
        {formatEur(stock.value)}
      </Tile>
    </div>
  );
}
