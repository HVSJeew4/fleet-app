import { z } from 'zod';

/**
 * The schemas for the parts forms.
 *
 * Change 003-parts-stock-ledger / T5. Spec FR-2, FR-3, FR-5, FR-6, NFR-2.
 *
 * One schema per form, used by the form AND the server action (CLAUDE.md
 * rule 4). Blank number boxes are errors, never 0: z.coerce.number('') is 0,
 * and 0 is a legitimate stock figure, so nothing downstream would question it
 * (learning L6).
 *
 * There is no stock field on the edit schema on purpose. Stock changes only
 * through a movement (migration 0014): opening stock on create, stock in,
 * stocktake, or maintenance usage.
 */

const blankToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const optionalText = z.preprocess(blankToUndefined, z.string().trim().max(200).optional());

/** A required number from a FormData box. Blank is an error, not zero. */
const requiredNumber = (message: string) =>
  z.preprocess(blankToUndefined, z.coerce.number({ error: message }).finite(message));

const optionalNumber = (message: string) =>
  z.preprocess(blankToUndefined, z.coerce.number({ error: message }).finite(message).optional());

export const PART_CATEGORIES = [
  'engine',
  'brakes',
  'tyres',
  'electrical',
  'suspension',
  'transmission',
  'body',
  'other',
] as const;

export const UNIT_SUGGESTIONS = ['pcs', 'set', 'litre', 'drum', 'can', 'kg'] as const;

// ---------------------------------------------------------------------------
// Part (create and edit)
// ---------------------------------------------------------------------------

const partFields = {
  name: z.string().trim().min(1, 'Enter the part name.').max(120),
  part_no: z.preprocess(blankToUndefined, z.string().trim().max(64).optional()),
  category: z.enum(PART_CATEGORIES, { error: 'Choose a category.' }),
  unit: z.string().trim().min(1, 'Enter the unit.').max(16),
  unit_cost: requiredNumber('Enter the unit cost.').pipe(
    z.number().min(0, 'Unit cost cannot be negative.').max(1_000_000)
  ),
  supplier: optionalText,
  min_stock: requiredNumber('Enter the minimum stock level.').pipe(
    z.number().min(0, 'Minimum stock cannot be negative.').max(1_000_000)
  ),
  // Comma-separated in the form, text[] in the table.
  compatible_vehicle_types: z.preprocess(
    (v) =>
      typeof v === 'string'
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter((s) => s !== '')
        : v,
    z.array(z.string().max(32)).default([])
  ),
};

export const partUpdateSchema = z.object(partFields);

export const partCreateSchema = z.object({
  ...partFields,
  // Recorded as an opening_balance movement by the database (FR-2).
  opening_stock: optionalNumber('Enter the opening stock as a number.').pipe(
    z.number().min(0, 'Opening stock cannot be negative.').max(1_000_000).optional()
  ),
});

export type PartCreateInput = z.infer<typeof partCreateSchema>;
export type PartUpdateInput = z.infer<typeof partUpdateSchema>;

// ---------------------------------------------------------------------------
// Stock in (FR-5, BRD FR-PRT-02)
// ---------------------------------------------------------------------------

export const stockInSchema = z.object({
  date: z.iso.date('Enter a valid date.'),
  quantity: requiredNumber('Enter the quantity received.').pipe(
    z.number().positive('Quantity must be more than zero.').max(1_000_000)
  ),
  unit_cost: requiredNumber('Enter the unit cost.').pipe(
    z.number().min(0, 'Unit cost cannot be negative.').max(1_000_000)
  ),
  supplier: optionalText,
});

export type StockInInput = z.infer<typeof stockInSchema>;

// ---------------------------------------------------------------------------
// Stocktake (FR-6, FR-7, BRD FR-PRT-03)
// ---------------------------------------------------------------------------

export const stocktakeSchema = z.object({
  counted: requiredNumber('Enter the counted quantity.').pipe(
    z.number().min(0, 'A count cannot be negative.').max(1_000_000)
  ),
  // The stock the person saw when they opened the form. The database refuses
  // the stocktake if it has moved since (FR-7).
  expected: requiredNumber('Missing the stock level the count was based on.'),
  reason: z.string().trim().min(1, 'Give a reason for the stocktake.').max(500),
});

export type StocktakeInput = z.infer<typeof stocktakeSchema>;

// ---------------------------------------------------------------------------
// Form plumbing
// ---------------------------------------------------------------------------

export type PartFieldErrors = Partial<Record<keyof PartCreateInput, string>>;
export type StockInFieldErrors = Partial<Record<keyof StockInInput, string>>;
export type StocktakeFieldErrors = Partial<Record<keyof StocktakeInput, string>>;

export interface FormState<E> {
  error?: string;
  fieldErrors?: E;
  ok?: boolean;
  /** Stocktake only: the movement written, 0 when the count matched. */
  delta?: number;
}

const PART_FIELDS = [
  'name',
  'part_no',
  'category',
  'unit',
  'unit_cost',
  'supplier',
  'min_stock',
  'compatible_vehicle_types',
  'opening_stock',
] as const;

/** Keeps the field list in one place, beside the schema. */
function pick(formData: FormData, fields: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((f) => [f, formData.get(f) ?? undefined]));
}

export const partFromFormData = (fd: FormData) => pick(fd, PART_FIELDS);
export const stockInFromFormData = (fd: FormData) =>
  pick(fd, ['date', 'quantity', 'unit_cost', 'supplier']);
export const stocktakeFromFormData = (fd: FormData) => pick(fd, ['counted', 'expected', 'reason']);
