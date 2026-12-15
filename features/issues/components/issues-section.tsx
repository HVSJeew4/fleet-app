import Link from 'next/link';
import type { Route } from 'next';

import { Section } from '@/features/shared/section';
import { Badge } from '@/components/ui/badge';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { ISSUES_PAGE_SIZE, recentIssues } from '../queries';

/**
 * Issues and breakdowns reported against one vehicle.
 *
 * Change 002-vehicles-documents-detail / T13. Spec FR-20. Change 006 FR-14:
 * each row links to the issue's page.
 *
 * The empty message says "none reported", not "none" — the difference matters
 * when someone is deciding whether to send this truck out.
 */
export async function IssuesSection({ vehicleId }: { vehicleId: string }) {
  const result = await recentIssues(vehicleId);

  return (
    <Section
      title={strings.vehicles.detail.issues}
      result={result}
      limit={ISSUES_PAGE_SIZE}
      emptyMessage="No issues reported for this vehicle."
    >
      {(rows) => (
        <ul className="divide-y text-sm">
          {rows.map((i) => (
            <li key={i.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
              <span className="w-24 shrink-0 text-muted-foreground">
                {formatDate(i.reported_at)}
              </span>
              <Badge
                className={
                  i.severity === 'vehicle_stopped' || i.severity === 'major'
                    ? 'border-transparent bg-status-overdue-surface text-status-overdue'
                    : 'border-transparent bg-status-upcoming-surface text-status-upcoming'
                }
              >
                {i.severity.replace('_', ' ')}
              </Badge>
              <Link
                href={`/app/issues/${i.id}` as Route}
                className="min-w-0 flex-1 truncate underline-offset-4 hover:underline"
              >
                {i.description}
              </Link>
              <span className="ml-auto text-muted-foreground capitalize">
                {i.status.replace('_', ' ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
