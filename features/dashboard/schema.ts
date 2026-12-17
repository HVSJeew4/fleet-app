import { z } from 'zod';

/**
 * The shape of fn_fleet_dashboard's jsonb document.
 *
 * Change 008-dashboards-reports / T4. Spec FR-2. Design D8.
 *
 * Parsed, not cast: if the SQL and this file drift, the parse fails and the
 * page shows its error card rather than a dashboard of undefineds read as
 * zeros (FR-6). Nullable fields are the ones with no meaningful value when
 * there is no distance or no fuel.
 */

const num = z.number();
const nullableNum = z.number().nullable();
const costCount = z.object({ cost: num, count: num });

export const dashboardSchema = z.object({
  range: z.object({ from: z.string(), to: z.string() }),
  status: z.object({
    active: num,
    on_trip: num,
    in_maintenance: num,
    broken_down: num,
    inactive: num,
  }),
  alerts: z.object({
    service: z.object({ upcoming: num, due: num, overdue: num }),
    document: z.object({ upcoming: num, due: num, expired: num }),
    other: num,
  }),
  stock: z.object({
    value: num,
    low_count: num,
    low_items: z.array(
      z.object({
        part_id: z.string(),
        name: z.string(),
        part_no: z.string().nullable(),
        qty: num,
        min: num,
      })
    ),
  }),
  totals: z.object({
    maintenance_cost: num,
    fuel_cost: num,
    litres: num,
    distance_km: num,
    litres_per_100km: nullableNum,
    cost_per_km: nullableNum,
    breakdowns: num,
    downtime_days: num,
  }),
  fleet_litres_per_100km: nullableNum,
  months: z.array(
    z.object({
      month: z.string(),
      maintenance_cost: num,
      fuel_cost: num,
      distance_km: num,
      breakdowns: num,
      litres_per_100km: nullableNum,
    })
  ),
  vehicles: z.array(
    z.object({
      vehicle_id: z.string(),
      registration_no: z.string(),
      maintenance_cost: num,
      repair_cost: num,
      distance_km: num,
      litres_per_100km: nullableNum,
      cost_per_km: nullableNum,
      breakdowns: num,
      downtime_days: num,
    })
  ),
  by_category: z.array(z.object({ category: z.string(), cost: num, count: num })),
  by_type: z.object({ planned: costCount, unplanned: costCount }),
  by_performer: z.object({ in_house: costCount, driver: costCount, external: costCount }),
  top_problems: z.array(
    z.object({
      vehicle_id: z.string(),
      registration_no: z.string(),
      breakdowns: num,
      repair_cost: num,
      downtime_days: num,
      open_issues: num,
    })
  ),
});

export type Dashboard = z.infer<typeof dashboardSchema>;
export type DashboardVehicle = Dashboard['vehicles'][number];
export type DashboardMonth = Dashboard['months'][number];
