import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { requireRole, RULE_WRITE_ROLES } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { RuleForm } from '@/features/service-rules/components/rule-form';
import { getRule, ruleScopeOptions } from '@/features/service-rules/queries';

export const metadata: Metadata = { title: strings.settings.rules.editTitle };

/** Change 007-service-rules-alerts / T6. Spec FR-16. Fleet Manager only. */
export default async function EditRulePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(RULE_WRITE_ROLES);
  const { id } = await params;

  const [rule, options] = await Promise.all([getRule(id), ruleScopeOptions()]);
  if (rule === null) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight">{strings.settings.rules.editTitle}</h1>
      <div className="mt-6">
        <RuleForm rule={rule} options={options} />
      </div>
    </div>
  );
}
