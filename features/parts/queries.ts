import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';
import { userNames } from '@/features/shared/user-names';
import type { PartRow, PartUsageRow, StockMovementRow, Views } from '@/lib/db';

/**
 * Reads for parts and stock.
 *
 * Change 002 / T14 added recentPartsUsed for the vehicle page. Change
 * 003-parts-stock-ledger / T6 adds the catalogue, part detail, movement
 * history and usage history (spec FR-1, FR-14).
 *
 * Everything reads under the caller's session, so RLS decides. Stock figures
 * come from the column the ledger maintains (migration 0014); nothing here
 * sums movements or multiplies quantities (CLAUDE.md rule 3).
 */

export const PARTS_PAGE_SIZE = 20;

/**
 * Upper bound on the catalogue list. The BRD's open question ("How many
 * spare-part types are kept in stock today?") has no answer yet; the demo has
 * twelve. The list filters and sorts in the browser, so it loads the whole
 * catalogue -- this cap only stops a runaway, and the page says so if hit.
 */
export const PARTS_LIST_LIMIT = 1000;

// ---------------------------------------------------------------------------
// Vehicle detail page (change 002)
// ---------------------------------------------------------------------------

export type PartUsedSummary = Views<'v_vehicle_parts_used'>;

export async function recentPartsUsed(
  vehicleId: string
): Promise<SectionResult<PartUsedSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('v_vehicle_parts_used')
      .select('*', { count: 'exact' })
      .eq('vehicle_id', vehicleId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(PARTS_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}

// ---------------------------------------------------------------------------
// Catalogue (FR-1) and one part (FR-14)
// ---------------------------------------------------------------------------

export async function listParts(): Promise<{ rows: PartRow[]; total: number }> {
  const supabase = await createClient();

  const { data, error, count } = await supabase
    .from('parts')
    .select('*', { count: 'exact' })
    .order('name', { ascending: true })
    .limit(PARTS_LIST_LIMIT);

  if (error !== null) throw error;
  return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
}

export async function getPart(id: string): Promise<PartRow | null> {
  const supabase = await createClient();

  const { data, error } = await supabase.from('parts').select('*').eq('id', id).maybeSingle();

  if (error !== null) throw error;
  return data;
}

/** A movement with its author's display name, null when unknown (004 FR-14). */
export type PartMovement = StockMovementRow & { author: string | null };

/** The part's ledger, newest first, bounded (FR-14), with "by <name>" (004 FR-14). */
export async function partMovements(partId: string): Promise<SectionResult<PartMovement>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('stock_movements')
      .select('*', { count: 'exact' })
      .eq('part_id', partId)
      .order('at', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(PARTS_PAGE_SIZE);

    if (error !== null) throw error;

    // One v_user_names lookup for the page, not a join (004 design decision 5).
    const movements = data ?? [];
    const names = await userNames(movements.map((m) => m.created_by));
    const rows = movements.map((m) => ({
      ...m,
      author: m.created_by === null ? null : (names.get(m.created_by) ?? null),
    }));
    return { rows, total: count ?? rows.length };
  });
}

/** Which vehicles used the part, when and at what cost (BRD FR-PRT-05). */
export async function partUsage(partId: string): Promise<SectionResult<PartUsageRow>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('v_part_usage')
      .select('*', { count: 'exact' })
      .eq('part_id', partId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(PARTS_PAGE_SIZE);

    if (error !== null) throw error;
    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}
