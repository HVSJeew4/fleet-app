/**
 * The readable label of a stored service type key.
 *
 * Change 010-excel-import-demo-polish / T6. Spec FR-16, AC-11. Design D7.
 *
 * Service types are stored as keys (`engine_oil`, see `normaliseServiceType`
 * in features/service-rules/schema.ts). This is the display inverse: the
 * underscores become spaces and the first letter is capitalised, so
 * `engine_oil` reads "Engine oil". Display only: never store or submit it.
 */
export function serviceTypeLabel(key: string | null | undefined): string {
  if (key === null || key === undefined) return '';
  const text = key.trim().replace(/_+/g, ' ').trim();
  if (text === '') return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}
