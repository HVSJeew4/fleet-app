import type { SheetDef } from './types';

import { documentsSheet } from './sheets/documents';
import { maintenanceSheet } from './sheets/maintenance';
import { partsSheet } from './sheets/parts';
import { vehiclesSheet } from './sheets/vehicles';

/**
 * The import's sheet registry.
 *
 * Change 010-excel-import-demo-polish / T4. Spec FR-2. Design D1.
 *
 * One definition per sheet. The template, its Instructions sheet and the
 * parser are all built from these, so a column is declared once here and once
 * in fn_import's key list (0022), and a Vitest test holds the two together.
 * Business rules (duplicates, history for new vehicles only, service types)
 * stay in fn_import: this side only turns cells into typed JSON.
 */

/** Write order: vehicles before their history; parts on their own. */
export const SHEETS: readonly SheetDef[] = [
  vehiclesSheet,
  partsSheet,
  documentsSheet,
  maintenanceSheet,
];

export * from './types';
