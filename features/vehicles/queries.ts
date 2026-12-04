import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { VehicleRow, VehicleSummaryRow } from '@/lib/db';

/**
 * Reads for the vehicle list and the detail header.
 *
 * Change 002-vehicles-documents-detail / T7. Decision D3, spec FR-04, FR-22.
 *
 * Everything derived comes from `v_vehicle_summary`: total maintenance cost,
 * cost per km, litres per 100 km, downtime days, open issue and alert counts.
 * None of it is computed here. The view already aggregates a vehicle's whole
 * history, and a figure recalculated in TypeScript from whatever rows a page
 * happened to load would quietly mean something different from the same figure
 * on the dashboard (CLAUDE.md rule 3).
 *
 * All of these read under the caller's session, so RLS decides what comes
 * back. An editor and an owner calling the same function get different rows,
 * and neither needs to know that.
 */

/**
 * Every vehicle the caller may see, with its derived figures.
 *
 * Unbounded on purpose: the fleet is about fifty trucks (BRD 2), the view is
 * one row each, and filtering, searching and sorting all happen in the table
 * without another round trip. If the fleet ever outgrows that, this is the
 * function to page — not the component.
 */
export async function listVehicles(): Promise<VehicleSummaryRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('v_vehicle_summary')
    .select('*')
    .order('registration_no', { ascending: true });

  if (error !== null) throw error;
  return data ?? [];
}

/**
 * One vehicle's derived figures, for the detail header.
 *
 * Returns null when the vehicle does not exist OR when RLS hides it — the two
 * are deliberately the same answer. Telling someone that a registration they
 * cannot see nonetheless exists is information they have not been granted.
 */
export async function getVehicleSummary(id: string): Promise<VehicleSummaryRow | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('v_vehicle_summary')
    .select('*')
    .eq('vehicle_id', id)
    .maybeSingle();

  if (error !== null) throw error;
  return data;
}

/**
 * The vehicle's own columns, for the edit form.
 *
 * The summary view carries what the header shows; the form needs the fields a
 * person typed — VIN, engine number, tank capacity, purchase date, notes.
 */
export async function getVehicle(id: string): Promise<VehicleRow | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('vehicles')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error !== null) throw error;
  return data;
}

/**
 * The distinct values already in use, to suggest in the form.
 *
 * vehicle_type and fuel_type are free text because BRD open question 234 is
 * still open. Suggesting what the fleet already uses keeps the data tidy
 * without deciding that question in code.
 */
export async function listVehicleTypeSuggestions(): Promise<{
  types: string[];
  fuels: string[];
}> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('vehicles')
    .select('vehicle_type, fuel_type');

  if (error !== null) return { types: [], fuels: [] };

  const types = new Set<string>();
  const fuels = new Set<string>();
  for (const row of data ?? []) {
    if (row.vehicle_type !== '') types.add(row.vehicle_type);
    if (row.fuel_type !== '') fuels.add(row.fuel_type);
  }

  return {
    types: [...types].sort(),
    fuels: [...fuels].sort(),
  };
}
