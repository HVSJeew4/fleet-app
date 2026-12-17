import type { Metadata } from 'next';

import { requireRole, RULE_WRITE_ROLES } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { RuleForm } from '@/features/service-rules/components/rule-form';
import { ruleScopeOptions } from '@/features/service-rules/queries';

export const metadata: Metadata = { title: strings.settings.rules.newTitle };

/** Change 007-service-rules-alerts / T6. Spec FR-16. Fleet Manager only. */
export default async function NewRulePage() {
  await requireRole(RULE_WRITE_ROLES);
  const options = await ruleScopeOptions();

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight">{strings.settings.rules.newTitle}</h1>
      <div className="mt-6">
        <RuleForm rule={null} options={options} />
      </div>
    </div>
  );
}
