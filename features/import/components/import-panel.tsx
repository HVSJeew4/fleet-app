'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { startTransition, useActionState, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { strings } from '@/lib/strings';

import { importFile, type ImportState } from '../actions';
import { MAX_FILE_BYTES } from '../limits';
import { SHEETS } from '../registry';
import type { SheetCounts } from '../report';
import { IssueTable } from './issue-table';

/**
 * Upload, check and import. Change 010 / T5. Spec FR-13, FR-14, EC-1.
 *
 * Check and Import submit the same form with a different intent. Import is
 * enabled only after a clean check of the file that is still selected; the
 * server re-checks everything anyway (EC-6).
 */

const p = strings.import.page;
const pv = strings.import.preview;

function CountsTable({ counts }: { counts: SheetCounts }) {
  const [sheet, created, skipped] = pv.countsHeader;
  return (
    <Table data-testid="import-counts">
      <TableHeader>
        <TableRow>
          <TableHead>{sheet}</TableHead>
          <TableHead className="text-right">{created}</TableHead>
          <TableHead className="text-right">{skipped}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {SHEETS.map((s) => (
          <TableRow key={s.key} data-sheet={s.key}>
            <TableCell>{s.name}</TableCell>
            <TableCell
              className="text-right tabular-nums"
              data-testid={`import-new-${s.key}`}
            >
              {counts[s.key].new}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {counts[s.key].skipped}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Message({
  tone,
  children,
  testId,
}: {
  tone: 'error' | 'ok';
  children: React.ReactNode;
  testId: string;
}) {
  const cls =
    tone === 'error'
      ? 'border-destructive/40 bg-destructive/5 text-destructive'
      : 'border-status-ok/40 bg-status-ok-surface text-status-ok';
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      data-testid={testId}
      className={`rounded-md border px-3 py-2 text-sm ${cls}`}
    >
      {children}
    </p>
  );
}

export function ImportPanel() {
  const [state, formAction, pending] = useActionState<ImportState, FormData>(importFile, {
    phase: 'idle',
  });
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const tooLarge = file !== null && file.size > MAX_FILE_BYTES;

  const sameFile =
    state.phase === 'checked' &&
    file !== null &&
    file.name === state.fileName &&
    file.size === state.fileSize;
  const canImport = state.phase === 'checked' && state.ok && sameFile && !pending;

  return (
    <div className="flex flex-col gap-6">
      <form
        // Not `action={formAction}`: React resets a form after its action,
        // which would empty the file input behind an enabled Import button.
        // Submitting by hand keeps the checked file selected for Import.
        onSubmit={(e) => {
          e.preventDefault();
          const submitter = (e.nativeEvent as SubmitEvent).submitter;
          const data = new FormData(e.currentTarget, submitter);
          startTransition(() => formAction(data));
        }}
        className="flex flex-col gap-3"
        data-testid="import-form"
      >
        <Label htmlFor="import-file">{p.fileLabel}</Label>
        <Input
          id="import-file"
          name="file"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          required
          className="max-w-md"
          data-testid="import-file"
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            setFile(f === undefined ? null : { name: f.name, size: f.size });
          }}
        />
        {tooLarge ? (
          <Message tone="error" testId="import-too-large">
            {strings.import.parse.tooLarge}
          </Message>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            name="intent"
            value="check"
            disabled={pending || file === null || tooLarge}
            data-testid="import-check"
          >
            {pending ? p.checking : p.check}
          </Button>
          <Button
            type="submit"
            name="intent"
            value="run"
            variant="secondary"
            disabled={!canImport || tooLarge}
            data-testid="import-run"
          >
            {pending ? p.importing : p.import}
          </Button>
        </div>
        {state.phase === 'checked' && state.ok && !sameFile ? (
          <p className="text-sm text-muted-foreground">
            {file === null ? p.reselect : p.fileChanged}
          </p>
        ) : null}
      </form>

      {state.phase === 'error' ? (
        <Message tone="error" testId="import-error">
          {state.message}
        </Message>
      ) : null}

      {state.phase === 'checked' ? (
        <section
          className="flex flex-col gap-4"
          data-testid="import-preview"
          data-ok={state.ok}
        >
          <h2 className="text-base font-semibold">{pv.title}</h2>
          {state.ok ? (
            <Message tone="ok" testId="import-ready">
              {pv.ready}
            </Message>
          ) : (
            <Message tone="error" testId="import-has-errors">
              {pv.hasErrors.replace('{count}', String(state.totalIssues))}
            </Message>
          )}
          <CountsTable counts={state.counts} />
          {state.issues.length > 0 ? (
            <>
              {state.totalIssues > state.issues.length ? (
                <p className="text-sm text-muted-foreground">
                  {pv.showingFirst
                    .replace('{shown}', String(state.issues.length))
                    .replace('{total}', String(state.totalIssues))}
                </p>
              ) : null}
              <IssueTable issues={state.issues} testId="import-errors" />
            </>
          ) : null}
          {state.warnings.length > 0 ? (
            <>
              <h3 className="text-sm font-semibold">{pv.warningsTitle}</h3>
              <IssueTable issues={state.warnings} testId="import-warnings" />
            </>
          ) : null}
        </section>
      ) : null}

      {state.phase === 'imported' ? (
        <section
          className="flex flex-col gap-3"
          data-testid="import-done"
          data-run={state.runId}
        >
          <h2 className="text-base font-semibold">{strings.import.done.title}</h2>
          <Message tone="ok" testId="import-done-body">
            {strings.import.done.body
              .replace('{vehicles}', String(state.counts.vehicles.new))
              .replace('{documents}', String(state.counts.documents.new))
              .replace('{maintenance}', String(state.counts.maintenance.new))
              .replace('{parts}', String(state.counts.parts.new))
              .replace('{skipped}', String(state.counts.parts.skipped))}
          </Message>
          <CountsTable counts={state.counts} />
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href={'/app/vehicles' as Route}>
                {strings.import.done.vehiclesLink}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={'/app/parts' as Route}>{strings.import.done.partsLink}</Link>
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
