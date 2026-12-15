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

import { deleteMaintenance } from '../actions';
import type { MaintenanceDeleteState } from '../schema';

/**
 * Delete a maintenance record, Fleet Manager only.
 *
 * Change 004-maintenance-records / T6. Spec FR-8.
 *
 * The database puts the parts back into stock as reversal movements and
 * refuses a record that fixes an issue; this dialog only asks and shows the
 * action's answer. On success the action redirects to the list.
 */
export function DeleteMaintenanceDialog({
  recordId,
  linkedToIssue,
}: {
  recordId: string;
  linkedToIssue: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<MaintenanceDeleteState, FormData>(
    deleteMaintenance,
    {}
  );

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" data-testid="maintenance-delete">
          {strings.maintenance.delete.button}
        </Button>
      </AlertDialogTrigger>

      <AlertDialogContent>
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={recordId} />

          <AlertDialogHeader>
            <AlertDialogTitle>{strings.maintenance.delete.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {linkedToIssue
                ? strings.maintenance.delete.linkedExplain
                : strings.maintenance.delete.body}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {state.error === undefined ? null : (
            <p
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel type="button">{strings.maintenance.delete.cancel}</AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={pending}
              data-testid="maintenance-delete-confirm"
            >
              {pending ? strings.common.loading : strings.maintenance.delete.confirm}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
