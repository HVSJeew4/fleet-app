import type { Metadata } from 'next';
import Link from 'next/link';
import type { Route } from 'next';

import { Button } from '@/components/ui/button';
import { CONSOLE_ROLES, ISSUE_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { BoardFilters } from '@/features/issues/components/board-filters';
import { IssueBoard } from '@/features/issues/components/issue-board';
import { issueBoard } from '@/features/issues/queries';
import { parseIssueBoardFilters } from '@/features/issues/schema';
import { vehicleOptions } from '@/features/maintenance/components/form-options';

export const metadata: Metadata = { title: strings.issues.title };

/**
 * The issues board: four status columns, filtered in the query.
 *
 * Change 006-issue-reporting / T6. Spec FR-9, AC-15.
 *
 * Every console role reads it. "New issue" is hidden from the Owner; the
 * action and RLS are what actually refuse. The vehicle filter offers every
 * visible vehicle, inactive ones included, because the board still lists
 * their issues (EC-4).
 */
export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireRole(CONSOLE_ROLES);
  const filters = parseIssueBoardFilters(await searchParams);

  const [columns, vehicles] = await Promise.all([issueBoard(filters), vehicleOptions()]);
  const mayWrite = ISSUE_WRITE_ROLES.includes(user.profile.role);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{strings.issues.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{strings.issues.subtitle}</p>
        </div>

        {mayWrite ? (
          <Button asChild>
            <Link href={'/app/issues/new' as Route} data-testid="issue-new">
              {strings.issues.newIssue}
            </Link>
          </Button>
        ) : null}
      </div>

      <BoardFilters key={JSON.stringify(filters)} filters={filters} vehicles={vehicles} />

      <IssueBoard columns={columns} />
    </div>
  );
}
