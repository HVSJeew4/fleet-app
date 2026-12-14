'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { authorizeRole, NotPermittedError, PARTS_WRITE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';

import {
  partCreateSchema,
  partFromFormData,
  partUpdateSchema,
  stockInFromFormData,
  stockInSchema,
  stocktakeFromFormData,
  stocktakeSchema,
  type FormState,
  type PartFieldErrors,
  type StockInFieldErrors,
  type StocktakeFieldErrors,
} from './schema';

/**
 * Writes for parts and stock.
 *
 * Change 003-parts-stock-ledger / T6. Spec FR-2, FR-3, FR-5, FR-6, FR-7, NFR-1.
 *
 * Same order as every action since change 002: authorizeRole, then Zod on the
 * server, then the write under the caller's session so RLS still decides.
 *
 * None of these sets a stock figure. Opening stock goes in as qty_in_stock on
 * insert, which the database turns into an opening_balance movement; stock in
 * is a movement; a stocktake is fn_stocktake. Migration 0014 refuses any other
 * route, so there is nothing here to get wrong.
 *
 * There is no deletePart: no RLS policy allows it, and an action that is always
 * refused reads like a feature that is merely broken.
 */

const PARTS_PATH = '/app/parts';

type PartState = FormState<PartFieldErrors>;
type StockInState = FormState<StockInFieldErrors>;
type StocktakeState = FormState<StocktakeFieldErrors>;

function fieldErrorsFrom<E extends Record<string, string | undefined>>(error: z.ZodError): E {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out as E;
}

async function guard<S extends { error?: string }>(): Promise<S | null> {
  try {
    await authorizeRole(PARTS_WRITE_ROLES);
    return null;
  } catch (error) {
    if (error instanceof NotPermittedError) return { error: error.message } as S;
    throw error;
  }
}

function writeError(error: { code?: string; message?: string; hint?: string }): PartState {
  // 23505 unique_violation -- part_no is the only unique column (spec EC-5).
  if (error.code === '23505') {
    return { fieldErrors: { part_no: strings.parts.form.duplicatePartNo } };
  }
  if (error.code === '42501') return { error: strings.errors.notPermitted };
  return { error: strings.errors.saveFailed };
}

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

export async function createPart(_previous: PartState, formData: FormData): Promise<PartState> {
  const refused = await guard<PartState>();
  if (refused) return refused;

  const parsed = partCreateSchema.safeParse(partFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom<PartFieldErrors>(parsed.error) };

  const { opening_stock, ...part } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('parts')
    // The database records this as an opening_balance movement (FR-2).
    .insert({ ...part, qty_in_stock: opening_stock ?? 0 })
    .select('id')
    .maybeSingle();

  if (error !== null) return writeError(error);
  if (data === null) return { error: strings.errors.notPermitted };

  revalidatePath(PARTS_PATH);
  redirect(`${PARTS_PATH}/${data.id}`);
}

export async function updatePart(_previous: PartState, formData: FormData): Promise<PartState> {
  const refused = await guard<PartState>();
  if (refused) return refused;

  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) return { error: strings.errors.notFound };

  // No stock field: partUpdateSchema drops opening_stock (FR-3).
  const parsed = partUpdateSchema.safeParse(partFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom<PartFieldErrors>(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('parts')
    .update(parsed.data)
    .eq('id', id.data)
    .select('id')
    .maybeSingle();

  if (error !== null) return writeError(error);
  // A denied UPDATE matches no row and raises nothing.
  if (data === null) return { error: strings.errors.notFound };

  revalidatePath(PARTS_PATH);
  revalidatePath(`${PARTS_PATH}/${id.data}`);
  redirect(`${PARTS_PATH}/${id.data}`);
}

// ---------------------------------------------------------------------------
// Movements
// ---------------------------------------------------------------------------

export async function stockIn(_previous: StockInState, formData: FormData): Promise<StockInState> {
  const refused = await guard<StockInState>();
  if (refused) return refused;

  const partId = z.guid().safeParse(formData.get('part_id'));
  if (!partId.success) return { error: strings.errors.notFound };

  const parsed = stockInSchema.safeParse(stockInFromFormData(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom<StockInFieldErrors>(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from('stock_movements').insert({
    part_id: partId.data,
    movement_type: 'in',
    source: 'stock_in',
    quantity: parsed.data.quantity,
    unit_cost: parsed.data.unit_cost,
    supplier: parsed.data.supplier ?? null,
    at: parsed.data.date,
  });

  if (error !== null) {
    return { error: error.code === '42501' ? strings.errors.notPermitted : strings.errors.saveFailed };
  }

  revalidatePath(PARTS_PATH);
  revalidatePath(`${PARTS_PATH}/${partId.data}`);
  return { ok: true };
}

export async function stocktake(
  _previous: StocktakeState,
  formData: FormData
): Promise<StocktakeState> {
  const refused = await guard<StocktakeState>();
  if (refused) return refused;

  const partId = z.guid().safeParse(formData.get('part_id'));
  if (!partId.success) return { error: strings.errors.notFound };

  const parsed = stocktakeSchema.safeParse(stocktakeFromFormData(formData));
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom<StocktakeFieldErrors>(parsed.error) };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('fn_stocktake', {
    p_part_id: partId.data,
    p_counted: parsed.data.counted,
    p_expected: parsed.data.expected,
    p_reason: parsed.data.reason,
  });

  if (error !== null) {
    // FR-7: stock moved between opening the form and submitting it.
    if (error.hint === 'stock_changed') return { error: strings.parts.stocktake.changed };
    if (error.code === '42501') return { error: strings.errors.notPermitted };
    return { error: strings.errors.saveFailed };
  }

  revalidatePath(PARTS_PATH);
  revalidatePath(`${PARTS_PATH}/${partId.data}`);
  return { ok: true, delta: Number(data ?? 0) };
}
