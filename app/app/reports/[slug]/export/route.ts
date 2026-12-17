import { CONSOLE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { reportParamsFromSearch } from '@/features/reports/definitions/params';
import { reportFor } from '@/features/reports/definitions/registry';
import { writeCsv } from '@/features/reports/export/csv';
import { toCells } from '@/features/reports/export/to-cells';
import { writeXlsx } from '@/features/reports/export/xlsx';
import { EXPORT_CAP, reportAll } from '@/features/reports/list-queries';
import { romeToday } from '@/features/reports/schema';

/**
 * Export a list report as XLSX or CSV.
 *
 * Change 009-list-reports-export / T6. Spec FR-9 … FR-13, EC-1. Design D7.
 *
 * Same roles, same parsing and same SQL function as the page (NFR-2), unpaged
 * and through the caller's own session — so a user exports exactly what they
 * may read, and the service role is never involved (CLAUDE.md rule 6).
 */

const CONTENT_TYPES = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8',
} as const;

function plain(status: number, body: string): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  // The proxy already sends drivers and signed-out users away; this is the
  // same belt-and-braces check every console page makes.
  await requireRole(CONSOLE_ROLES);

  const def = reportFor((await params).slug);
  if (def === null) return plain(404, strings.errors.notFound);

  const url = new URL(request.url);
  const format = url.searchParams.get('format');
  if (format !== 'xlsx' && format !== 'csv') return plain(400, strings.reports.list.badFormat);

  const search: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    if (key !== 'format' && key !== 'page') search[key] = value;
  });
  const report = reportParamsFromSearch(def, search, romeToday());

  let result;
  try {
    result = await reportAll(def, report);
  } catch (error) {
    console.error(`[export:${def.slug}] query failed`, error);
    return plain(500, strings.reports.list.failedTitle);
  }
  if (result.status === 'too_many') return plain(413, strings.reports.list.tooManyResponse(EXPORT_CAP));

  const cells = toCells(def, result.rows);
  const filename = `fleet-${def.slug}-${report.range.from}_${report.range.to}.${format}`;
  const body = format === 'csv' ? writeCsv(cells) : new Uint8Array(writeXlsx(def.title, cells));

  return new Response(body, {
    status: 200,
    headers: {
      'content-type': CONTENT_TYPES[format],
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}
