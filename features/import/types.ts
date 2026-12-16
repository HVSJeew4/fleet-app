/**
 * Types for the import sheet registry. Change 010 / T4. Design D1.
 */

export type ColumnKind = 'text' | 'int' | 'number' | 'date' | 'list' | 'service_type';

export interface ImportColumn {
  /** JSON key sent to fn_import: the table column. */
  key: string;
  /** Header shown in the template, from lib/strings.ts. */
  header: string;
  required: boolean;
  kind: ColumnKind;
  /** Text length, mirroring the table constraint. */
  max?: number;
  /** Number range, mirroring fn_import's spec. */
  min?: number;
  maxValue?: number;
  /** For 'list': the stored value and the label people type. */
  values?: readonly { value: string; label: string }[];
  /** A note for the Instructions sheet. */
  help?: string;
}

export type SheetKey = 'vehicles' | 'documents' | 'maintenance' | 'parts';

export interface SheetDef {
  key: SheetKey;
  /** Worksheet name, from lib/strings.ts. */
  name: string;
  columns: readonly ImportColumn[];
}

export const MAX_DATA_ROWS = 2000;
export const MAX_COLUMNS = 40;

/** Pairs each enum value with its label, in the constant's order. */
export function listValues<T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
): readonly { value: T; label: string }[] {
  return values.map((value) => ({ value, label: labels[value] }));
}
