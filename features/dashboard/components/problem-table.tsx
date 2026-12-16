import type { Route } from 'next';
import Link from 'next/link';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { strings } from '@/lib/strings';

import { formatCount, formatDays, formatEur } from '@/features/reports/format';
import { rangeQuery } from '@/features/reports/schema';

import type { Dashboard } from '../schema';

/**
 * Top 10 problem vehicles (FR-5, BRD journey 4). The ranking is the SQL's
 * (spec "Problem score"); this table only shows it. Each row opens the
 * vehicle report for the same range, which explains the number.
 */
export function ProblemTable({
  rows,
  range,
}: {
  rows: Dashboard['top_problems'];
  range: { from: string; to: string };
}) {
  const p = strings.dashboard.problems;

  return (
    <Card className="gap-3 py-4" data-testid="problem-table">
      <CardHeader className="gap-1 px-4">
        <CardTitle className="text-sm font-medium">{p.title}</CardTitle>
        <CardDescription className="text-xs">{p.hint}</CardDescription>
      </CardHeader>
      <CardContent className="px-4">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{p.empty}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{p.vehicle}</TableHead>
                <TableHead className="text-right">{p.breakdowns}</TableHead>
                <TableHead className="text-right">{p.repairCost}</TableHead>
                <TableHead className="text-right">{p.downtime}</TableHead>
                <TableHead className="text-right">{p.openIssues}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.vehicle_id}>
                  <TableCell>
                    <Link
                      href={`/app/reports/vehicles/${r.vehicle_id}?${rangeQuery(range)}` as Route}
                      className="font-medium underline-offset-2 hover:underline"
                      data-testid="problem-vehicle-link"
                    >
                      {r.registration_no}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(r.breakdowns)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatEur(r.repair_cost)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatDays(r.downtime_days)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(r.open_issues)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
