import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PARTS_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { PartForm } from '@/features/parts/components/part-form';
import { getPart } from '@/features/parts/queries';

export const metadata: Metadata = { title: strings.parts.editPart };

/**
 * Edit a part's catalogue fields. Stock is not among them (spec FR-3).
 *
 * Change 003-parts-stock-ledger / T8.
 */
export default async function EditPartPage({ params }: { params: Promise<{ id: string }> }) {
  // requireRole, not authorizeRole: the Owner reads parts but may not write
  // them, and a mistyped URL should land them on their home, not an error.
  await requireRole(PARTS_WRITE_ROLES);

  const { id } = await params;
  const part = await getPart(id);
  if (part === null) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight">
        {strings.parts.editPart} — {part.name}
      </h1>

      <div className="mt-6">
        <PartForm part={part} />
      </div>
    </div>
  );
}
