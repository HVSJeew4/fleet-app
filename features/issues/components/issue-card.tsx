import Link from 'next/link';
import type { Route } from 'next';

import { strings } from '@/lib/strings';

import { IssueSeverityBadge } from '@/features/shared/status-badge';

import type { IssueCard as IssueCardData } from '../queries';
import { formatIssueTime } from './format';

/**
 * One issue on the board (FR-9): registration, severity, category, two lines
 * of description, reporter and time. The whole card links to the detail page.
 */
export function IssueCard({ card }: { card: IssueCardData }) {
  return (
    <li>
      <Link
        href={`/app/issues/${card.id}` as Route}
        data-testid="issue-card"
        data-issue-id={card.id}
        data-severity={card.severity}
        className="flex flex-col gap-1.5 rounded-md border bg-card p-3 text-sm shadow-xs transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">{card.registration_no ?? '—'}</span>
          <IssueSeverityBadge severity={card.severity} />
        </div>
        <span className="text-xs text-muted-foreground">
          {strings.parts.categories[card.category]}
        </span>
        <p className="line-clamp-2">{card.description}</p>
        <div className="flex flex-wrap justify-between gap-x-2 text-xs text-muted-foreground">
          <span>{card.reporter ?? strings.common.unknownUser}</span>
          <span className="tabular-nums">{formatIssueTime(card.reported_at)}</span>
        </div>
      </Link>
    </li>
  );
}
