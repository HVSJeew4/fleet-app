import type { Metadata } from 'next';

import { PARTS_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { PartForm } from '@/features/parts/components/part-form';

export const metadata: Metadata = { title: strings.parts.newPart };

/**
 * Add a part to the catalogue.
 *
 * Change 003-parts-stock-ledger / T8. Spec FR-2.
 */
export default async function NewPartPage() {
  // requireRole, not authorizeRole: the Owner reads parts but may not write
  // them, and a mistyped URL should land them on their home, not an error.
  await requireRole(PARTS_WRITE_ROLES);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight">{strings.parts.newPart}</h1>

      <div className="mt-6">
        <PartForm />
      </div>
    </div>
  );
}
