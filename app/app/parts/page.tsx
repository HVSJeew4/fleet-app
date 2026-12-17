import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { CONSOLE_ROLES, PARTS_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { PartsTable } from '@/features/parts/components/parts-table';
import { listParts } from '@/features/parts/queries';

export const metadata: Metadata = { title: strings.parts.title };

/**
 * The parts catalogue.
 *
 * Change 003-parts-stock-ledger / T8. Spec FR-1.
 *
 * Every console role reads it. "New part" is hidden from roles that may not
 * write (the Owner); the action and RLS are what actually refuse.
 */
export default async function PartsPage() {
  const user = await requireRole(CONSOLE_ROLES);
  const { rows, total } = await listParts();

  const mayWrite = PARTS_WRITE_ROLES.includes(user.profile.role);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{strings.parts.title}</h1>

        {mayWrite ? (
          <Button asChild>
            <Link href="/app/parts/new" data-testid="parts-new">
              {strings.parts.newPart}
            </Link>
          </Button>
        ) : null}
      </div>

      <div className="mt-6">
        <PartsTable parts={rows} total={total} />
      </div>
    </div>
  );
}
