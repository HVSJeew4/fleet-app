import type { ReactNode } from 'react';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';

import type { SectionResult } from './section-result';

/**
 * One section of the vehicle detail page, in whichever of its four states it
 * actually reached.
 *
 * Change 002-vehicles-documents-detail / T6. Decision D5, spec FR-23, FR-24.
 *
 * The page is a hub of eight independent reads. Each renders its own outcome,
 * so one failing query shows a failed section and the other seven still tell
 * the reader what they know — rather than the whole page becoming an error, or
 * worse, the failure disappearing into an empty list.
 */

interface SectionProps<T> {
  title: string;
  result: SectionResult<T>;
  /** Rendered when the query succeeded and returned rows. */
  children: (rows: T[]) => ReactNode;
  /** What "nothing here" means for this section — a count of zero is a claim. */
  emptyMessage?: string;
  /** Add, renew, "view all" — hidden unless there is something to act on. */
  action?: ReactNode;
  /** How many rows the query was bounded to, for the "showing N of M" line. */
  limit?: number;
  className?: string;
}

export function Section<T>({
  title,
  result,
  children,
  emptyMessage,
  action,
  limit,
  className,
}: SectionProps<T>) {
  return (
    <Card className={cn('gap-4 py-4', className)}>
      <CardHeader className="gap-0 px-4">
        <CardTitle className="text-base font-medium">{title}</CardTitle>
        {action !== undefined && result.status === 'ok' ? (
          <div data-slot="card-action" className="self-start">
            {action}
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="px-4">
        <SectionBody
          result={result}
          emptyMessage={emptyMessage}
          limit={limit}
          render={children}
        />
      </CardContent>
    </Card>
  );
}

function SectionBody<T>({
  result,
  emptyMessage,
  limit,
  render,
}: {
  result: SectionResult<T>;
  emptyMessage?: string;
  limit?: number;
  render: (rows: T[]) => ReactNode;
}) {
  // Red, and it says the rest of the page is fine. A reader who sees this must
  // not conclude anything about the vehicle from it.
  if (result.status === 'failed') {
    return (
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3">
        <p className="text-sm font-medium text-destructive">{strings.section.failedTitle}</p>
        <p className="mt-1 text-sm text-muted-foreground">{strings.section.failedBody}</p>
      </div>
    );
  }

  // Grey, and it says whose information it is. Not an error, and not empty.
  if (result.status === 'denied') {
    return (
      <div className="rounded-md border border-dashed p-3">
        <p className="text-sm font-medium">{strings.section.deniedTitle}</p>
        <p className="mt-1 text-sm text-muted-foreground">{strings.section.deniedBody}</p>
      </div>
    );
  }

  if (result.rows.length === 0) {
    return (
      <p className="py-2 text-sm text-muted-foreground">
        {emptyMessage ?? strings.section.emptyDefault}
      </p>
    );
  }

  return (
    <>
      {render(result.rows)}
      {/* Spec FR-24: the history is bounded in the query, so the page says so
          rather than implying these are all the rows there are. */}
      {limit !== undefined && result.total > result.rows.length ? (
        <p className="mt-3 text-xs text-muted-foreground">
          {strings.vehicles.detail.showingLatest
            .replace('{count}', String(result.rows.length))
            .replace('{total}', String(result.total))}
        </p>
      ) : null}
    </>
  );
}

/** What a section looks like while its query is in flight. */
export function SectionSkeleton({ title, rows = 3 }: { title: string; rows?: number }) {
  return (
    <Card className="gap-4 py-4">
      <CardHeader className="gap-0 px-4">
        <CardTitle className="text-base font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 px-4">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}
