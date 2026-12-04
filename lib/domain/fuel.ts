/**
 * Fuel and distance arithmetic.
 *
 * Change 001-foundation-auth-shell / T11. Spec FR-43.
 *
 * BRD FR-TRP-04: "The system calculates distance driven, fuel used and fuel
 * consumption (litres per 100 km) per trip."
 *
 * Mirrors `v_trip_metrics` and `fn_flag_fuel_anomaly`
 * (supabase/migrations/0006_views.sql, 0004_functions.sql).
 *
 * The recurring decision in this module: an unknown figure is `null`, never 0.
 * Zero litres per 100 km would read on a dashboard as a remarkably efficient
 * truck rather than as missing data, and the Owner is meant to make decisions
 * from these numbers (BRD 13).
 */

import { DEFAULT_THRESHOLDS, type Thresholds } from './thresholds';

export interface Refuel {
  litres: number;
  cost: number | null;
}

export interface TripReadings {
  startOdometerKm: number;
  /** Null while the trip is open. */
  endOdometerKm: number | null;
  refuels: readonly Refuel[];
}

export interface TripMetrics {
  /** Null while the trip is open. Negative if the readings disagree. */
  distanceKm: number | null;
  litresRefuelled: number;
  fuelCost: number;
  /** Null when distance or fuel is unknown or non-positive. Spec EC-10. */
  litresPer100Km: number | null;
  /**
   * True when the end odometer is below the start. The trip is still
   * calculated and stored; the Fleet Manager is asked to check it.
   * Spec EC-01 / BRD FR-TRP-06.
   */
  odometerWentBackwards: boolean;
}

/** Round to `places` decimals without floating-point surprises. */
function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function computeTripMetrics(trip: TripReadings): TripMetrics {
  const litresRefuelled = round(
    trip.refuels.reduce((sum, r) => sum + r.litres, 0),
    2,
  );
  const fuelCost = round(
    trip.refuels.reduce((sum, r) => sum + (r.cost ?? 0), 0),
    2,
  );

  const distanceKm =
    trip.endOdometerKm === null ? null : trip.endOdometerKm - trip.startOdometerKm;

  const odometerWentBackwards = distanceKm !== null && distanceKm < 0;

  // Spec EC-10: zero distance has no consumption figure at all. Neither does a
  // trip with no refuel recorded — we know what was burned only if it was bought.
  const litresPer100Km =
    distanceKm !== null && distanceKm > 0 && litresRefuelled > 0
      ? round((litresRefuelled * 100) / distanceKm, 2)
      : null;

  return {
    distanceKm,
    litresRefuelled,
    fuelCost,
    litresPer100Km,
    odometerWentBackwards,
  };
}

/**
 * Average litres per 100 km across trips, ignoring those with no figure.
 *
 * Distance-weighted, not a mean of the per-trip rates: a 2,000 km run and a
 * 50 km shunt should not count equally towards a vehicle's consumption.
 */
export function averageLitresPer100Km(
  trips: readonly TripReadings[],
): number | null {
  let totalDistance = 0;
  let totalLitres = 0;

  for (const trip of trips) {
    const m = computeTripMetrics(trip);
    if (m.litresPer100Km === null || m.distanceKm === null || m.distanceKm <= 0) {
      continue;
    }
    totalDistance += m.distanceKm;
    totalLitres += m.litresRefuelled;
  }

  if (totalDistance <= 0 || totalLitres <= 0) return null;
  return round((totalLitres * 100) / totalDistance, 2);
}

export interface FuelAnomaly {
  isAnomaly: boolean;
  tripLitresPer100Km: number | null;
  averageLitresPer100Km: number | null;
  /** Percentage above the average. Null when there is nothing to compare. */
  percentAbove: number | null;
  /**
   * Why no comparison was made, when `isAnomaly` is false and nothing was
   * wrong — so a UI can say "not enough history yet" rather than "fine".
   */
  reason: 'ok' | 'above-average' | 'no-trip-figure' | 'insufficient-history';
}

/**
 * Is this trip's consumption unusual for this vehicle?
 *
 * ARCHITECTURE 7: "if litres per 100 km is more than 20% above that vehicle's
 * 90-day average, raise an alert."
 *
 * Needs `minimumSample` comparable trips before it will fire. Spec FR-22: an
 * average of one trip is not an average, and a false alert in week one costs
 * the manager's trust in every later alert.
 */
export function detectFuelAnomaly(
  trip: TripReadings,
  historyWithinWindow: readonly TripReadings[],
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
  minimumSample = 3,
): FuelAnomaly {
  const tripMetrics = computeTripMetrics(trip);

  if (tripMetrics.litresPer100Km === null) {
    return {
      isAnomaly: false,
      tripLitresPer100Km: null,
      averageLitresPer100Km: null,
      percentAbove: null,
      reason: 'no-trip-figure',
    };
  }

  const comparable = historyWithinWindow.filter(
    (t) => computeTripMetrics(t).litresPer100Km !== null,
  );

  if (comparable.length < minimumSample) {
    return {
      isAnomaly: false,
      tripLitresPer100Km: tripMetrics.litresPer100Km,
      averageLitresPer100Km: null,
      percentAbove: null,
      reason: 'insufficient-history',
    };
  }

  const average = averageLitresPer100Km(comparable);

  if (average === null || average <= 0) {
    return {
      isAnomaly: false,
      tripLitresPer100Km: tripMetrics.litresPer100Km,
      averageLitresPer100Km: average,
      percentAbove: null,
      reason: 'insufficient-history',
    };
  }

  const percentAbove = round(
    ((tripMetrics.litresPer100Km - average) / average) * 100,
    1,
  );
  const isAnomaly = percentAbove > thresholds.fuelAnomalyPct;

  return {
    isAnomaly,
    tripLitresPer100Km: tripMetrics.litresPer100Km,
    averageLitresPer100Km: average,
    percentAbove,
    reason: isAnomaly ? 'above-average' : 'ok',
  };
}

/**
 * Cost per kilometre. BRD FR-RPT, "Cost per kilometre per vehicle".
 * Null rather than Infinity when nothing has been driven.
 */
export function costPerKm(totalCost: number, distanceKm: number): number | null {
  if (distanceKm <= 0) return null;
  return round(totalCost / distanceKm, 4);
}
