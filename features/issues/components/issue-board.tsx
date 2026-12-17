import { strings } from '@/lib/strings';

import type { IssueColumn } from '../queries';
import { IssueCard } from './issue-card';

/**
 * The four status columns (FR-9). Each header shows the true count; a column
 * holding fewer cards than that says so.
 */
export function IssueBoard({ columns }: { columns: IssueColumn[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {columns.map((column) => (
        <section
          key={column.status}
          data-testid="issue-column"
          data-status={column.status}
          aria-labelledby={`issue-column-${column.status}`}
          className="flex min-w-0 flex-col gap-3 rounded-lg border bg-muted/40 p-3"
        >
          <header className="flex items-baseline justify-between gap-2">
            <h2 id={`issue-column-${column.status}`} className="text-sm font-semibold">
              {strings.issues.statuses[column.status]}
              {column.status === 'resolved' ? (
                <span className="ml-1 font-normal text-muted-foreground">
                  · {strings.issues.board.resolvedWindow}
                </span>
              ) : null}
            </h2>
            <span
              className="text-sm tabular-nums text-muted-foreground"
              data-testid="issue-column-count"
            >
              {column.total}
            </span>
          </header>

          {column.cards.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              {strings.issues.board.emptyColumn}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {column.cards.map((card) => (
                <IssueCard key={card.id} card={card} />
              ))}
            </ul>
          )}

          {column.total > column.cards.length ? (
            <p className="text-xs text-muted-foreground">
              {strings.issues.board.showingFirst(column.cards.length, column.total)}
            </p>
          ) : null}
        </section>
      ))}
    </div>
  );
}
