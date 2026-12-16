import { PART_CATEGORIES } from '@/features/parts/schema';
import { strings } from '@/lib/strings';

import { listValues, type SheetDef } from '../types';

const h = strings.import.columns.parts;

/** A part whose number already exists is skipped with a warning (fn_import). */
export const partsSheet: SheetDef = {
  key: 'parts',
  name: strings.import.sheets.parts,
  columns: [
    { key: 'part_no', header: h.part_no, required: false, kind: 'text', max: 64 },
    { key: 'name', header: h.name, required: true, kind: 'text', max: 120 },
    {
      key: 'category',
      header: h.category,
      required: true,
      kind: 'list',
      values: listValues(PART_CATEGORIES, strings.parts.categories),
    },
    { key: 'unit', header: h.unit, required: true, kind: 'text', max: 16 },
    {
      key: 'unit_cost',
      header: h.unit_cost,
      required: true,
      kind: 'number',
      min: 0,
      maxValue: 1_000_000,
    },
    { key: 'supplier', header: h.supplier, required: false, kind: 'text', max: 200 },
    {
      key: 'min_stock',
      header: h.min_stock,
      required: false,
      kind: 'number',
      min: 0,
      maxValue: 1_000_000,
    },
    {
      key: 'opening_stock',
      header: h.opening_stock,
      required: false,
      kind: 'number',
      min: 0,
      maxValue: 1_000_000,
      help: strings.import.help.opening_stock,
    },
  ],
};
