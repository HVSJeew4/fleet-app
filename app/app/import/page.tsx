import type { Metadata } from 'next';

import { Button } from '@/components/ui/button';
import { requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { ImportPanel } from '@/features/import/components/import-panel';
import { RunsTable } from '@/features/import/components/runs-table';
import { listRecentRuns } from '@/features/import/queries';

export const metadata: Metadata = { title: strings.import.page.title };

/**
 * One-time Excel import.
 *
 * Change 010-excel-import-demo-polish / T5. Spec FR-13. ARCHITECTURE 4:
 * "Data Import | One-time Excel import | Manager".
 *
 * The Fleet Manager uploads. The Owner sees the runs and may undo one, but
 * gets no upload form; fn_import refuses the Owner anyway (42501).
 */
export default async function ImportPage() {
  const user = await requireRole(['owner', 'fleet_manager']);
  const runs = await listRecentRuns();
  const isManager = user.profile.role === 'fleet_manager';

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">
            {strings.import.page.title}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {strings.import.page.intro}
          </p>
        </div>
        {isManager ? (
          <Button asChild variant="outline">
            {/* A file download, not a page: a plain anchor, not next/link. */}
            <a href="/app/import/template" data-testid="import-template">
              {strings.import.page.downloadTemplate}
            </a>
          </Button>
        ) : null}
      </div>

      {isManager ? (
        <ImportPanel />
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="import-owner-note">
          {strings.import.page.ownerReadOnly}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">{strings.import.runs.title}</h2>
        <RunsTable runs={runs} mayUndo={user.profile.role === 'owner'} />
      </section>
    </div>
  );
}
