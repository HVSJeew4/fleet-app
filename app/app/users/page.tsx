import type { Metadata } from 'next';

import { requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { AddPersonDialog } from '@/features/users/components/add-person-dialog';
import { UsersTable } from '@/features/users/components/users-table';
import { listUsers } from '@/features/users/queries';
import { assignableRoles } from '@/features/users/schema';

export const metadata: Metadata = { title: strings.users.title };

/**
 * Users. Change 010-excel-import-demo-polish / T9. Spec FR-17, FR-18.
 *
 * Owner and Fleet Manager (ARCHITECTURE 6.2, "Users" row); an Editor never
 * gets here (BRD 6: "no user management or deletion"). No invites: logins are
 * made in Supabase Authentication, so no service-role key is used.
 */
export default async function UsersPage() {
  const user = await requireRole(['owner', 'fleet_manager']);
  const users = await listUsers();
  const caller = { id: user.profile.id, role: user.profile.role };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">{strings.users.title}</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{strings.users.intro}</p>
        </div>
        <AddPersonDialog roles={assignableRoles(caller.role)} />
      </div>
      <UsersTable users={users} caller={caller} />
    </div>
  );
}
