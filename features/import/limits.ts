/**
 * Import limits shared by the server parser and the browser form, kept apart
 * from parse.ts so the browser bundle never pulls in SheetJS.
 * Change 010 / T5. Spec FR-4, FR-14.
 */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
