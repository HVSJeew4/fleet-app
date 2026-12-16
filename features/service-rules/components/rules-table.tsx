import Link from 'next/link';
import type { Route } from 'next';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { serviceTypeLabel } from '@/lib/domain/service-type';
import { strings } from '@/lib/strings';

import type { RuleListRow } from '../queries';

/** Every service rule (FR-15). Edit links only for the Fleet Manager. */
export function RulesTable({ rules, mayWrite }: { rules: RuleListRow[]; mayWrite: boolean }) {
  const t = strings.settings.rules;

  if (rules.length === 0) {
    return <p className="text-sm text-muted-foreground">{t.empty}</p>;
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.scope}</TableHead>
            <TableHead>{t.service}</TableHead>
            <TableHead className="text-right">{t.intervalKm}</TableHead>
            <TableHead className="text-right">{t.intervalMonths}</TableHead>
            <TableHead>{t.active}</TableHead>
            {mayWrite ? <TableHead className="w-16" /> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rules.map((r) => (
            <TableRow key={r.id} data-testid="rule-row" data-service={r.service_type}>
              <TableCell>
                {r.vehicle_id === null
                  ? t.typeLabel(r.vehicle_type ?? '')
                  : (r.registration_no ?? '—')}
              </TableCell>
              <TableCell className="font-medium">{serviceTypeLabel(r.service_type)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {r.interval_km === null ? '—' : r.interval_km.toLocaleString('en-GB')}
              </TableCell>
              <TableCell className="text-right tabular-nums">{r.interval_months ?? '—'}</TableCell>
              <TableCell>
                <Badge variant={r.is_active ? 'secondary' : 'outline'}>
                  {r.is_active ? t.active : t.inactive}
                </Badge>
              </TableCell>
              {mayWrite ? (
                <TableCell>
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/app/settings/rules/${r.id}` as Route} data-testid={`rule-edit-${r.id}`}>
                      {t.edit}
                    </Link>
                  </Button>
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
