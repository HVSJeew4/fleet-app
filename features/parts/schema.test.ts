import { describe, expect, it } from 'vitest';

import {
  partCreateSchema,
  partFromFormData,
  partUpdateSchema,
  stockInFromFormData,
  stockInSchema,
  stocktakeFromFormData,
  stocktakeSchema,
} from './schema';

/**
 * Change 003-parts-stock-ledger / T5. Spec AC-12.
 *
 * Every case goes through FormData, because that is where the coercion bugs
 * live (learning L6): '' becomes 0 under z.coerce.number().
 */

function fd(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const validPart = {
  name: 'Oil filter',
  part_no: 'OF-1',
  category: 'engine',
  unit: 'pcs',
  unit_cost: '28.50',
  supplier: '',
  min_stock: '5',
  compatible_vehicle_types: 'tractor, rigid',
};

describe('partCreateSchema', () => {
  it('parses a full form', () => {
    const r = partCreateSchema.safeParse(partFromFormData(fd({ ...validPart, opening_stock: '12' })));
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.unit_cost).toBe(28.5);
    expect(r.data.opening_stock).toBe(12);
    expect(r.data.supplier).toBeUndefined();
    expect(r.data.compatible_vehicle_types).toEqual(['tractor', 'rigid']);
  });

  it('treats a blank opening stock as not entered, not as 0', () => {
    const r = partCreateSchema.safeParse(partFromFormData(fd({ ...validPart, opening_stock: '' })));
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.opening_stock).toBeUndefined();
  });

  it('rejects a blank unit cost rather than reading it as 0', () => {
    const r = partCreateSchema.safeParse(partFromFormData(fd({ ...validPart, unit_cost: '' })));
    expect(r.success).toBe(false);
  });

  it('rejects a blank minimum stock rather than reading it as 0', () => {
    const r = partCreateSchema.safeParse(partFromFormData(fd({ ...validPart, min_stock: ' ' })));
    expect(r.success).toBe(false);
  });

  it('rejects negative opening stock and an unknown category', () => {
    expect(partCreateSchema.safeParse(partFromFormData(fd({ ...validPart, opening_stock: '-1' }))).success).toBe(false);
    expect(partCreateSchema.safeParse(partFromFormData(fd({ ...validPart, category: 'wheels' }))).success).toBe(false);
  });

  it('turns a blank part number into undefined', () => {
    const r = partCreateSchema.safeParse(partFromFormData(fd({ ...validPart, part_no: '' })));
    expect(r.success && r.data.part_no).toBeUndefined();
  });
});

describe('partUpdateSchema', () => {
  it('has no stock field: opening_stock is dropped on edit', () => {
    const r = partUpdateSchema.safeParse(partFromFormData(fd({ ...validPart, opening_stock: '99' })));
    expect(r.success).toBe(true);
    if (r.success) expect('opening_stock' in r.data).toBe(false);
  });
});

describe('stockInSchema', () => {
  const ok = { date: '2026-12-14', quantity: '3', unit_cost: '24', supplier: 'Demo Ricambi' };

  it('parses a stock-in', () => {
    const r = stockInSchema.safeParse(stockInFromFormData(fd(ok)));
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.quantity).toBe(3);
  });

  it('rejects a zero, negative or blank quantity', () => {
    for (const quantity of ['0', '-2', '']) {
      expect(stockInSchema.safeParse(stockInFromFormData(fd({ ...ok, quantity }))).success).toBe(false);
    }
  });

  it('rejects a bad date', () => {
    expect(stockInSchema.safeParse(stockInFromFormData(fd({ ...ok, date: '14/12/2026' }))).success).toBe(false);
  });
});

describe('stocktakeSchema', () => {
  const ok = { counted: '6', expected: '8', reason: 'Monthly count' };

  it('parses a stocktake, including a count of 0', () => {
    expect(stocktakeSchema.safeParse(stocktakeFromFormData(fd(ok))).success).toBe(true);
    const zero = stocktakeSchema.safeParse(stocktakeFromFormData(fd({ ...ok, counted: '0' })));
    expect(zero.success && zero.data.counted).toBe(0);
  });

  it('rejects a blank count rather than reading it as 0', () => {
    expect(stocktakeSchema.safeParse(stocktakeFromFormData(fd({ ...ok, counted: '' }))).success).toBe(false);
  });

  it('requires a reason', () => {
    expect(stocktakeSchema.safeParse(stocktakeFromFormData(fd({ ...ok, reason: '   ' }))).success).toBe(false);
  });

  it('accepts a negative expected figure (stock can be negative, 001 EC-07)', () => {
    expect(stocktakeSchema.safeParse(stocktakeFromFormData(fd({ ...ok, expected: '-2' }))).success).toBe(true);
  });
});
