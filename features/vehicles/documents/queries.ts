import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { VehicleDocumentRow } from '@/lib/db';

/**
 * Reads for a vehicle's documents.
 *
 * Change 002-vehicles-documents-detail / T11. Spec FR-15, FR-16. Decision D3.
 *
 * Everything comes from `v_vehicle_documents` (migration 0010), never from
 * `vehicle_documents` directly. The view carries two things this module must
 * not work out for itself:
 *
 *   `level`      — fn_document_level(expiry_date), the same function the alert
 *                  trigger uses, so the badge on screen cannot disagree with
 *                  the alert in the database (CLAUDE.md rule 3).
 *   `is_current` — the latest expiry per (vehicle, type), which is also what
 *                  decides whether a document alerts at all. One definition of
 *                  "current", shared by the page and the sweep.
 *
 * The view is security_invoker, so RLS applies exactly as it does to the
 * table: a driver reading this gets nothing.
 */

export interface VehicleDocuments {
  /** One per document type, the one that covers the vehicle now. */
  current: VehicleDocumentRow[];
  /** Everything a renewal replaced, newest first. Kept, never deleted (D2). */
  superseded: VehicleDocumentRow[];
}

export async function listVehicleDocuments(vehicleId: string): Promise<VehicleDocuments> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('v_vehicle_documents')
    .select('*')
    .eq('vehicle_id', vehicleId)
    // Nulls last: a document with no expiry sorts after dated ones, matching
    // how the view breaks ties when deciding which is current.
    .order('expiry_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error !== null) throw error;

  const rows = data ?? [];

  return {
    current: rows.filter((d) => d.is_current === true),
    superseded: rows.filter((d) => d.is_current !== true),
  };
}

/** One document, for the edit form. */
export async function getVehicleDocument(id: string): Promise<VehicleDocumentRow | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('v_vehicle_documents')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error !== null) throw error;
  return data;
}
