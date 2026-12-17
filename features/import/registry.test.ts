import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { Constants } from '@/lib/database.types';
import { strings } from '@/lib/strings';

import { SHEETS } from './registry';

/**
 * Change 010 / T4. Design D1: the registry and fn_import's key lists are the
 * two places a column lives, and the list values must equal the database
 * enums. Both drifts fail here rather than at import time.
 */

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/0022_import.sql'),
  'utf8',
);

/** The {"k":..,"t":..} spec constant for one sheet, from 0022. */
function sqlSpec(sheet: string): { k: string; t: string; req?: boolean; max?: number }[] {
  const match = new RegExp(`c_${sheet} constant jsonb := '(\\[[\\s\\S]*?\\])';`).exec(
    migration,
  );
  if (!match?.[1]) throw new Error(`no spec for ${sheet} in 0022`);
  return JSON.parse(match[1]) as { k: string; t: string; req?: boolean; max?: number }[];
}

const ENUM_OF: Record<string, readonly string[]> = {
  'enum:doc_type': Constants.public.Enums.doc_type,
  'enum:maintenance_record_type': Constants.public.Enums.maintenance_record_type,
  'enum:maintenance_category': Constants.public.Enums.maintenance_category,
  'enum:performed_by': Constants.public.Enums.performed_by,
};

describe('import registry', () => {
  it('writes vehicles before their history', () => {
    expect(SHEETS.map((s) => s.key)).toEqual([
      'vehicles',
      'parts',
      'documents',
      'maintenance',
    ]);
  });

  for (const sheet of SHEETS) {
    describe(sheet.name, () => {
      const spec = sqlSpec(sheet.key);

      it('has the same keys, in the same order, as fn_import', () => {
        expect(sheet.columns.map((c) => c.key)).toEqual(spec.map((s) => s.k));
      });

      it('agrees with fn_import on required and length', () => {
        for (const col of sheet.columns) {
          const s = spec.find((x) => x.k === col.key);
          expect(col.required, col.key).toBe(s?.req === true);
          expect(col.max, col.key).toBe(s?.max);
        }
      });

      it('lists every enum value, and only those', () => {
        for (const col of sheet.columns.filter((c) => c.kind === 'list')) {
          const t = spec.find((x) => x.k === col.key)?.t ?? '';
          expect(
            col.values?.map((v) => v.value),
            col.key,
          ).toEqual(ENUM_OF[t]);
          for (const v of col.values ?? []) expect(v.label, v.value).not.toBe('');
        }
      });

      it('has unique headers, all from strings', () => {
        const headers = sheet.columns.map((c) => c.header.toLowerCase());
        expect(new Set(headers).size).toBe(headers.length);
        expect(Object.values(strings.import.columns[sheet.key])).toEqual(
          sheet.columns.map((c) => c.header),
        );
      });
    });
  }
});
