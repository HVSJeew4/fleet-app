import type { Metadata } from 'next';
import Link from 'next/link';
import type { Route } from 'next';
import { notFound } from 'next/navigation';

import { CONSOLE_ROLES, ISSUE_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { IssueDetail } from '@/features/issues/components/issue-detail';
import { getIssue } from '@/features/issues/queries';

export const metadata: Metadata = { title: strings.issues.title };

/**
 * One issue, with the status moves and Log repair for writers.
 *
 * Change 006-issue-reporting / T6. Spec FR-10, AC-15.
 *
 * The Owner sees no actions (presentation only -- the action and RLS refuse
 * regardless).
 */
export default async function IssueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(CONSOLE_ROLES);
  const { id } = await params;

  const detail = await getIssue(id);
  if (detail === null) notFound();

  const mayWrite = ISSUE_WRITE_ROLES.includes(user.profile.role);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      <Link
        href={'/app/issues' as Route}
        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        ← {strings.issues.detail.backToBoard}
      </Link>
      <IssueDetail detail={detail} mayWrite={mayWrite} />
    </div>
  );
}
