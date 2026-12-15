import type { Metadata } from 'next';
import Link from 'next/link';
import type { Route } from 'next';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requireRole, RULE_WRITE_ROLES, SETTINGS_READ_ROLES } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { RulesTable } from '@/features/service-rules/components/rules-table';
import { listRules } from '@/features/service-rules/queries';
import { ThresholdsForm } from '@/features/settings/components/thresholds-form';
import { readThresholds } from '@/features/settings/queries';

export const metadata: Metadata = { title: strings.settings.title };

/**
 * Settings: service rules and alert thresholds.
 *
 * Change 007-service-rules-alerts / T6. Spec FR-15, AC-13, AC-14.
 *
 * ARCHITECTURE 6.2: the Owner reads, the Fleet Manager reads and writes, the
 * Editor and the driver never open it (requireRole sends them home).
 */
export default async function SettingsPage() {
  const user = await requireRole(SETTINGS_READ_ROLES);
  const mayWrite = RULE_WRITE_ROLES.includes(user.profile.role);

  const [rules, thresholds] = await Promise.all([listRules(), readThresholds()]);
  const t = strings.settings;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{t.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
        {mayWrite ? null : (
          <p className="mt-2 text-sm text-muted-foreground" data-testid="settings-read-only">
            {t.readOnly}
          </p>
        )}
      </div>

      <Card className="gap-4 py-4">
        <CardHeader className="gap-0 px-4">
          <CardTitle className="text-base font-medium">{t.rules.title}</CardTitle>
          {mayWrite ? (
            <div data-slot="card-action" className="self-start">
              <Button asChild size="sm">
                <Link href={'/app/settings/rules/new' as Route} data-testid="rule-add">
                  {t.rules.add}
                </Link>
              </Button>
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="px-4">
          <RulesTable rules={rules} mayWrite={mayWrite} />
        </CardContent>
      </Card>

      <Card className="gap-4 py-4">
        <CardHeader className="gap-0 px-4">
          <CardTitle className="text-base font-medium">{t.thresholds.title}</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          <ThresholdsForm key={JSON.stringify(thresholds)} values={thresholds} mayWrite={mayWrite} />
        </CardContent>
      </Card>
    </div>
  );
}
