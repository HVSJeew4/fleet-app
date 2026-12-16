import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import type { ImportRun } from '../queries';
import { UndoButton } from './undo-button';

/** The last 10 runs; the Owner gets Undo on imported ones (FR-13). */
export function RunsTable({ runs, mayUndo }: { runs: ImportRun[]; mayUndo: boolean }) {
  const r = strings.import.runs;
  if (runs.length === 0)
    return <p className="text-sm text-muted-foreground">{r.empty}</p>;

  return (
    <Table data-testid="import-runs">
      <TableHeader>
        <TableRow>
          {r.header.map((h, i) => (
            <TableHead key={i}>{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {runs.map((run) => (
          <TableRow
            key={run.id}
            data-run={run.id}
            data-file={run.fileName}
            data-status={run.status}
          >
            <TableCell className="whitespace-nowrap">
              {formatDate(run.createdAt)}
            </TableCell>
            <TableCell>{run.by ?? '—'}</TableCell>
            <TableCell className="max-w-xs truncate">{run.fileName}</TableCell>
            <TableCell className="whitespace-normal text-sm">
              {r.counts
                .replace('{vehicles}', String(run.counts.vehicles.new))
                .replace('{documents}', String(run.counts.documents.new))
                .replace('{maintenance}', String(run.counts.maintenance.new))
                .replace('{parts}', String(run.counts.parts.new))}
            </TableCell>
            <TableCell>
              <Badge variant={run.status === 'imported' ? 'secondary' : 'outline'}>
                {r.status[run.status]}
              </Badge>
            </TableCell>
            <TableCell className="text-right">
              {mayUndo && run.status === 'imported' ? (
                <UndoButton runId={run.id} />
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
