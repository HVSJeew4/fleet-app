import type { Metadata } from 'next';

import { ISSUE_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { NewIssueForm } from '@/features/issues/components/new-issue-form';
import { issueVehicleOptions } from '@/features/issues/queries';

export const metadata: Metadata = { title: strings.issues.newIssue };

/**
 * Log an issue from the console.
 *
 * Change 006-issue-reporting / T6. Spec FR-12, AC-15, EC-4.
 */
export default async function NewIssuePage() {
  // requireRole, not authorizeRole: the Owner reads issues but may not write
  // them, and a mistyped URL should land them on their home, not an error.
  await requireRole(ISSUE_WRITE_ROLES);
  const vehicles = await issueVehicleOptions();

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight">{strings.issues.newIssue}</h1>

      <div className="mt-6">
        <NewIssueForm vehicles={vehicles} />
      </div>
    </div>
  );
}
