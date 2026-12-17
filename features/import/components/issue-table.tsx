import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { strings } from '@/lib/strings';

import type { ImportIssue } from '../parse';

/** Problems or warnings from a check: sheet, row, column, message (FR-13). */
export function IssueTable({
  issues,
  testId,
}: {
  issues: ImportIssue[];
  testId: string;
}) {
  const [sheet, row, column, problem] = strings.import.preview.issueHeader;
  return (
    <Table data-testid={testId}>
      <TableHeader>
        <TableRow>
          <TableHead>{sheet}</TableHead>
          <TableHead className="text-right">{row}</TableHead>
          <TableHead>{column}</TableHead>
          <TableHead>{problem}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {issues.map((i, n) => (
          <TableRow key={n}>
            <TableCell>{i.sheet ?? strings.import.preview.fileLevel}</TableCell>
            <TableCell className="text-right tabular-nums">
              {i.row > 0 ? i.row : '—'}
            </TableCell>
            <TableCell>{i.column ?? '—'}</TableCell>
            <TableCell className="whitespace-normal">{i.message}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
