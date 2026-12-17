import { strings } from '@/lib/strings';

import { DEFAULT_PRESET, RANGE_PRESETS } from '../schema';
import { baseArgs, settle, type ReportDefinition } from './types';

/** Fuel log. Spec FR-1, FR-2, EC-3. Function fn_report_fuel (0021). */

const s = strings.reports.lists.fuel;

export const fuelReport: ReportDefinition = {
  slug: 'fuel',
  title: s.title,
  description: s.description,
  defaultPreset: DEFAULT_PRESET,
  presets: RANGE_PRESETS,
  filters: [],
  columns: [
    { key: 'at', header: s.columns.at, kind: 'datetime' },
    { key: 'registration_no', header: s.columns.vehicle, kind: 'text', href: (r) => `/app/vehicles/${String(r.vehicle_id)}` },
    { key: 'driver_name', header: s.columns.driver, kind: 'text' },
    { key: 'odometer_km', header: s.columns.odometer, kind: 'km' },
    { key: 'litres', header: s.columns.litres, kind: 'litres' },
    { key: 'cost', header: s.columns.cost, kind: 'eur' },
    { key: 'cost_per_litre', header: s.columns.costPerLitre, kind: 'eurPerLitre' },
    { key: 'location_text', header: s.columns.location, kind: 'text' },
  ],
  totals: [
    { column: 'litres', field: 'total_litres' },
    { column: 'cost', field: 'total_cost' },
  ],
  run: async (client, params, from, to) =>
    settle(await client.rpc('fn_report_fuel', baseArgs(params), { count: 'exact' }).range(from, to)),
};
