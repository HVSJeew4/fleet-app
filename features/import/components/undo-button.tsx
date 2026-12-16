'use client';

import { useActionState, useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { strings } from '@/lib/strings';

import { undoImport, type UndoState } from '../actions';

/** Owner only: undo an import run, after a confirm (FR-11, FR-13). */
export function UndoButton({ runId }: { runId: string }) {
  const r = strings.import.runs;
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<UndoState, FormData>(
    undoImport,
    {},
  );

  return (
    <AlertDialog open={open && state.done !== true} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" data-testid="import-undo">
          {r.undo}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={runId} />
          <AlertDialogHeader>
            <AlertDialogTitle>{r.undoTitle}</AlertDialogTitle>
            <AlertDialogDescription>{r.undoBody}</AlertDialogDescription>
          </AlertDialogHeader>
          {state.error === undefined ? null : (
            <p
              role="alert"
              data-testid="import-undo-error"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">{r.cancel}</AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={pending}
              data-testid="import-undo-confirm"
            >
              {pending ? strings.common.loading : r.undoConfirm}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
