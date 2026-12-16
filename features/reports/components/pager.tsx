import type { Route } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { strings } from '@/lib/strings';

/**
 * "Showing a–b of n" with Previous / Next (spec FR-4, EC-5). A page past the
 * end shows the true total and a way back, never an error.
 */
export function Pager({
  page,
  pageSize,
  shown,
  total,
  hrefFor,
}: {
  page: number;
  pageSize: number;
  shown: number;
  total: number;
  hrefFor: (page: number) => string;
}) {
  const l = strings.reports.list;
  const from = shown === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = shown === 0 ? 0 : from + shown - 1;
  const hasNext = page * pageSize < total;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <p className="text-sm text-muted-foreground" data-testid="report-showing">
        {shown === 0 && total > 0 ? l.pastEnd(total) : l.showing(from, to, total)}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefFor(page - 1) as Route} data-testid="report-prev">
              {l.previous}
            </Link>
          </Button>
        ) : null}
        {hasNext ? (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefFor(page + 1) as Route} data-testid="report-next">
              {l.next}
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
