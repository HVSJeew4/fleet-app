'use client';

import { useActionState } from 'react';

import { Button } from '@/components/ui/button';
import type { IssueStatus } from '@/lib/db';
import { strings } from '@/lib/strings';

import { setIssueStatus } from '../actions';
import { nextIssueActions, type IssueStatusState } from '../schema';

/**
 * The next status moves for an issue (FR-10), for the Fleet Manager and the
 * Editor. Which buttons show is presentation only: the database refuses a
 * backwards move, and the action turns that into "reload" (EC-2).
 *
 * One form, one submit button per move: the pressed button's name/value is
 * the target status.
 */
export function IssueStatusActions({ issueId, status }: { issueId: string; status: IssueStatus }) {
  const [state, formAction, pending] = useActionState<IssueStatusState, FormData>(
    setIssueStatus,
    {}
  );
  const moves = nextIssueActions(status);
  if (moves.length === 0) return null;

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <input type="hidden" name="id" value={issueId} />
      <div className="flex flex-wrap justify-end gap-2">
        {moves.map((target) => (
          <Button
            key={target}
            type="submit"
            name="status"
            value={target}
            variant={target === 'resolved' ? 'default' : 'outline'}
            disabled={pending}
            data-testid={`issue-action-${target}`}
          >
            {strings.issues.actions[target]}
          </Button>
        ))}
      </div>
      {state.error === undefined ? null : (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {state.error}
        </p>
      )}
    </form>
  );
}
