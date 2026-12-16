import { strings } from '@/lib/strings';

import { DEFAULT_PRESET, RANGE_PRESETS } from '../schema';
import { baseArgs, settle, type ReportDefinition } from './types';

/**
 * Trip log. Spec FR-1, FR-2. Function fn_report_trips (0021).
 * Each trip shows its distance as recorded; the distance total counts
 * positive trips only (spec definitions), which the SQL decides.
 */

const s = strings.reports.lists.trips;

export const tripsReport: ReportDefinition = {
  slug: 'trips',
  title: s.title,
  description: s.description,
  defaultPreset: DEFAULT_PRESET,
  presets: RANGE_PRESETS,
  filters: [{ key: 'driver', label: s.filters.driver, options: 'drivers' }],
  columns: [
    { key: 'start_at', header: s.columns.startAt, kind: 'datetime' },
    { key: 'end_at', header: s.columns.endAt, kind: 'datetime' },
    { key: 'registration_no', header: s.columns.vehicle, kind: 'text', href: (r) => `/app/vehicles/${String(r.vehicle_id)}` },
    { key: 'driver_name', header: s.columns.driver, kind: 'text' },
    { key: 'start_odometer_km', header: s.columns.startKm, kind: 'km' },
    { key: 'end_odometer_km', header: s.columns.endKm, kind: 'km' },
    { key: 'distance_km', header: s.columns.distance, kind: 'km' },
    { key: 'litres', header: s.columns.litres, kind: 'litres' },
    { key: 'fuel_cost', header: s.columns.fuelCost, kind: 'eur' },
    { key: 'litres_per_100km', header: s.columns.consumption, kind: 'l100' },
  ],
  totals: [
    { column: 'distance_km', field: 'total_distance_km' },
    { column: 'litres', field: 'total_litres' },
    { column: 'fuel_cost', field: 'total_fuel_cost' },
    { column: 'litres_per_100km', field: 'total_litres_per_100km' },
  ],
  run: async (client, params, from, to) =>
    settle(
      await client
        .rpc(
          'fn_report_trips',
          {
            ...baseArgs(params),
            ...(params.filters.driver !== undefined ? { p_driver_id: params.filters.driver } : {}),
          },
          { count: 'exact' }
        )
        .range(from, to)
    ),
};
