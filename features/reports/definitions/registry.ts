import { breakdownsReport } from './breakdowns';
import { expiryReport } from './expiry';
import { fuelReport } from './fuel';
import { maintenanceReport } from './maintenance';
import { partsUsageReport } from './parts-usage';
import { tripsReport } from './trips';
import { REPORT_SLUGS, type ReportDefinition, type ReportSlug } from './types';

/** Every list report by slug, in the order the reports home lists them (BRD 7.7). */
export const REPORTS: Readonly<Record<ReportSlug, ReportDefinition>> = {
  maintenance: maintenanceReport,
  breakdowns: breakdownsReport,
  trips: tripsReport,
  fuel: fuelReport,
  'parts-usage': partsUsageReport,
  expiry: expiryReport,
};

export function reportFor(slug: string): ReportDefinition | null {
  return (REPORT_SLUGS as readonly string[]).includes(slug) ? REPORTS[slug as ReportSlug] : null;
}
