import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CONSOLE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { vehicleOptions } from '@/features/maintenance/components/form-options';
import { ExportButtons } from '@/features/reports/components/export-buttons';
import { Pager } from '@/features/reports/components/pager';
import { RangeFilter } from '@/features/reports/components/range-filter';
import { ReportFilters, type ResolvedFilter } from '@/features/reports/components/report-filters';
import { ReportTable } from '@/features/reports/components/report-table';
import { reportParamsFromSearch, reportQuery } from '@/features/reports/definitions/params';
import { reportFor } from '@/features/reports/definitions/registry';
import { formatRange } from '@/features/reports/format';
import { dynamicFilterOptions, REPORT_PAGE_SIZE, reportPage } from '@/features/reports/list-queries';
import { rangeQuery, romeToday } from '@/features/reports/schema';

/**
 * One list report.
 *
 * Change 009-list-reports-export / T5. Spec FR-4 … FR-7, AC-9 … AC-11. Design D6.
 *
 * Generic: everything specific to the report — its function, filters, columns
 * and totals — is in its definition, which the export route reads too (NFR-2).
 */

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const def = reportFor((await params).slug);
  return { title: def?.title ?? strings.reports.title };
}

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(CONSOLE_ROLES);
  const def = reportFor((await params).slug);
  if (def === null) notFound();

  const today = romeToday();
  const report = reportParamsFromSearch(def, await searchParams, today);
  const basePath = `/app/reports/${def.slug}`;

  const [result, vehicles, loaded] = await Promise.all([
    reportPage(def, report),
    vehicleOptions(),
    dynamicFilterOptions(def),
  ]);

  const filters: ResolvedFilter[] = def.filters.map((f) => ({
    key: f.key,
    label: f.label,
    options: typeof f.options === 'string' ? (loaded[f.key] ?? []) : [...f.options],
  }));
  const stateKey = reportQuery(report, 1);
  const l = strings.reports.list;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={'/app/reports' as Route}
            className="text-sm text-muted-foreground underline-offset-2 hover:underline print:hidden"
          >
            {l.allReports}
          </Link>
          <h1 className="text-xl font-semibold tracking-tight" data-testid="report-heading">
            {def.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {def.description} · {formatRange(report.range)}
          </p>
        </div>
        <ExportButtons
          exportPath={`${basePath}/export`}
          query={stateKey}
          total={result.status === 'ok' ? result.total : 0}
        />
      </div>

      <RangeFilter
        key={`range-${stateKey}`}
        basePath={basePath}
        range={report.range}
        today={today}
        vehicles={vehicles}
        presets={def.presets}
        keep={report.filters}
      />

      <ReportFilters
        key={`filters-${stateKey}`}
        basePath={basePath}
        rangeQuery={rangeQuery(report.range)}
        filters={filters}
        current={report.filters}
      />

      {result.status === 'failed' ? (
        <div
          className="rounded-md border border-destructive/40 bg-destructive/5 p-4"
          role="alert"
          data-testid="report-failed"
        >
          <p className="text-sm font-medium text-destructive">{l.failedTitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">{l.failedBody}</p>
        </div>
      ) : (
        <>
          {result.total === 0 ? (
            <p
              className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
              data-testid="report-empty"
            >
              {l.empty}
            </p>
          ) : (
            <ReportTable def={def} rows={result.rows} />
          )}
          <Pager
            page={report.page}
            pageSize={REPORT_PAGE_SIZE}
            shown={result.rows.length}
            total={result.total}
            hrefFor={(page) => `${basePath}?${reportQuery(report, page)}`}
          />
        </>
      )}
    </div>
  );
}
