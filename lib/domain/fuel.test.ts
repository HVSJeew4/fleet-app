import { describe, expect, it } from 'vitest';

import {
  averageLitresPer100Km,
  computeTripMetrics,
  costPerKm,
  detectFuelAnomaly,
  type TripReadings,
} from './fuel';
import { DEFAULT_THRESHOLDS } from './thresholds';

/** A trip of `distanceKm` that consumed `litres`. */
const trip = (distanceKm: number, litres: number): TripReadings => ({
  startOdometerKm: 100_000,
  endOdometerKm: 100_000 + distanceKm,
  refuels: litres > 0 ? [{ litres, cost: litres * 1.7 }] : [],
});

// AC-15 enumerates the cases this block must cover.
describe('computeTripMetrics', () => {
  it('AC-15: a trip with no refuels has distance but no consumption figure', () => {
    const m = computeTripMetrics({
      startOdometerKm: 100_000,
      endOdometerKm: 100_800,
      refuels: [],
    });
    expect(m.distanceKm).toBe(800);
    expect(m.litresRefuelled).toBe(0);
    // Not zero: we know what was burned only if it was bought.
    expect(m.litresPer100Km).toBeNull();
  });

  it('AC-15: a trip with one refuel', () => {
    const m = computeTripMetrics({
      startOdometerKm: 100_000,
      endOdometerKm: 100_500,
      refuels: [{ litres: 150, cost: 255 }],
    });
    expect(m.distanceKm).toBe(500);
    expect(m.litresRefuelled).toBe(150);
    expect(m.litresPer100Km).toBe(30);
    expect(m.fuelCost).toBe(255);
  });

  it('AC-15: a trip with several refuels sums them', () => {
    const m = computeTripMetrics({
      startOdometerKm: 100_000,
      endOdometerKm: 102_000,
      refuels: [
        { litres: 300, cost: 510 },
        { litres: 250, cost: 425 },
        { litres: 50, cost: 85 },
      ],
    });
    expect(m.distanceKm).toBe(2_000);
    expect(m.litresRefuelled).toBe(600);
    expect(m.litresPer100Km).toBe(30);
    expect(m.fuelCost).toBe(1_020);
  });

  it('AC-15: zero distance yields no consumption figure, not zero (EC-10)', () => {
    const m = computeTripMetrics({
      startOdometerKm: 100_000,
      endOdometerKm: 100_000,
      refuels: [{ litres: 50, cost: 85 }],
    });
    expect(m.distanceKm).toBe(0);
    expect(m.litresPer100Km).toBeNull();
    expect(m.odometerWentBackwards).toBe(false);
  });

  it('AC-15: an end odometer below the start is flagged, not discarded (EC-01)', () => {
    const m = computeTripMetrics({
      startOdometerKm: 100_000,
      endOdometerKm: 99_500,
      refuels: [{ litres: 100, cost: 170 }],
    });
    expect(m.odometerWentBackwards).toBe(true);
    expect(m.distanceKm).toBe(-500);
    // The figure is withheld rather than computed from a negative distance.
    expect(m.litresPer100Km).toBeNull();
    // The litres were still bought, and still cost money.
    expect(m.litresRefuelled).toBe(100);
  });

  it('an open trip has no distance yet', () => {
    const m = computeTripMetrics({
      startOdometerKm: 100_000,
      endOdometerKm: null,
      refuels: [{ litres: 200, cost: 340 }],
    });
    expect(m.distanceKm).toBeNull();
    expect(m.litresPer100Km).toBeNull();
    expect(m.litresRefuelled).toBe(200);
  });

  it('treats a refuel with no cost as zero cost, not as zero litres', () => {
    const m = computeTripMetrics({
      startOdometerKm: 100_000,
      endOdometerKm: 100_500,
      refuels: [{ litres: 150, cost: null }],
    });
    expect(m.litresRefuelled).toBe(150);
    expect(m.fuelCost).toBe(0);
    expect(m.litresPer100Km).toBe(30);
  });

  it('rounds to two decimals without floating-point noise', () => {
    const m = computeTripMetrics({
      startOdometerKm: 0,
      endOdometerKm: 333,
      refuels: [{ litres: 100, cost: 0.1 + 0.2 }],
    });
    expect(m.litresPer100Km).toBe(30.03);
    expect(m.fuelCost).toBe(0.3);
  });
});

describe('averageLitresPer100Km', () => {
  it('is null when nothing comparable exists', () => {
    expect(averageLitresPer100Km([])).toBeNull();
    expect(averageLitresPer100Km([trip(0, 50)])).toBeNull();
  });

  it('weights by distance, so a short shunt does not skew a long run', () => {
    // 2,000 km at 30 l/100km, then 50 km at 100 l/100km.
    // Unweighted mean would be 65; distance-weighted is 31.7.
    const avg = averageLitresPer100Km([trip(2_000, 600), trip(50, 50)]);
    expect(avg).toBeCloseTo(31.71, 1);
  });

  it('ignores trips with no consumption figure', () => {
    expect(averageLitresPer100Km([trip(1_000, 300), trip(500, 0)])).toBe(30);
  });
});

describe('detectFuelAnomaly', () => {
  const normal = [trip(1_000, 300), trip(1_000, 300), trip(1_000, 300)];

  it('fires above the configured percentage (ARCHITECTURE 7)', () => {
    // 36 l/100km against an average of 30 is 20% above — not "more than".
    const over = detectFuelAnomaly(trip(1_000, 370), normal);
    expect(over.isAnomaly).toBe(true);
    expect(over.averageLitresPer100Km).toBe(30);
    expect(over.reason).toBe('above-average');
  });

  it('does not fire exactly at the threshold — "more than 20% above"', () => {
    const at = detectFuelAnomaly(trip(1_000, 360), normal);
    expect(at.percentAbove).toBe(20);
    expect(at.isAnomaly).toBe(false);
    expect(at.reason).toBe('ok');
  });

  it('does not fire for consumption at or below the average', () => {
    expect(detectFuelAnomaly(trip(1_000, 300), normal).isAnomaly).toBe(false);
    expect(detectFuelAnomaly(trip(1_000, 200), normal).isAnomaly).toBe(false);
  });

  it('stays silent below the minimum sample, and says why (FR-22)', () => {
    const result = detectFuelAnomaly(trip(1_000, 900), [trip(1_000, 300)]);
    expect(result.isAnomaly).toBe(false);
    expect(result.reason).toBe('insufficient-history');
    expect(result.averageLitresPer100Km).toBeNull();
  });

  it('stays silent when the trip itself has no figure', () => {
    const result = detectFuelAnomaly(trip(0, 50), normal);
    expect(result.isAnomaly).toBe(false);
    expect(result.reason).toBe('no-trip-figure');
  });

  it('counts only comparable trips towards the minimum sample', () => {
    // Three trips, but two have no consumption figure.
    const result = detectFuelAnomaly(trip(1_000, 900), [
      trip(1_000, 300),
      trip(0, 100),
      trip(500, 0),
    ]);
    expect(result.reason).toBe('insufficient-history');
  });

  it('honours a configured anomaly percentage', () => {
    const strict = { ...DEFAULT_THRESHOLDS, fuelAnomalyPct: 5 };
    expect(detectFuelAnomaly(trip(1_000, 320), normal).isAnomaly).toBe(false);
    expect(detectFuelAnomaly(trip(1_000, 320), normal, strict).isAnomaly).toBe(true);
  });
});

describe('costPerKm', () => {
  it('divides cost by distance', () => {
    expect(costPerKm(1_200, 10_000)).toBe(0.12);
  });

  it('is null rather than Infinity when nothing was driven', () => {
    expect(costPerKm(1_200, 0)).toBeNull();
    expect(costPerKm(0, 0)).toBeNull();
  });
});
