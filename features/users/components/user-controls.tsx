'use client';

import { startTransition, useActionState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { UserRole } from '@/lib/db';
import { strings } from '@/lib/strings';

import { setActive, updateRole } from '../actions';
import type { UserActionState } from '../schema';

/**
 * Role and active controls for one person. Change 010 / T9. Spec FR-17.
 *
 * Shown only where the caller may act (mayManage); the database refuses the
 * rest anyway, and its answer is shown under the row.
 */
export function UserControls({
  id,
  name,
  role,
  isActive,
  roles,
}: {
  id: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  roles: readonly UserRole[];
}) {
  const [roleState, roleAction, rolePending] = useActionState<UserActionState, FormData>(
    updateRole,
    {},
  );
  const [activeState, activeAction, activePending] = useActionState<
    UserActionState,
    FormData
  >(setActive, {});
  const error = roleState.error ?? activeState.error;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <Select
          value={role}
          disabled={rolePending}
          onValueChange={(next) => {
            const data = new FormData();
            data.set('id', id);
            data.set('role', next);
            startTransition(() => roleAction(data));
          }}
        >
          <SelectTrigger
            className="h-8 w-40"
            aria-label={strings.users.roleLabel.replace('{name}', name)}
            data-testid="user-role"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {roles.map((r) => (
              <SelectItem key={r} value={r}>
                {strings.roles[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <form action={activeAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="is_active" value={isActive ? 'false' : 'true'} />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={activePending}
            data-testid="user-active"
          >
            {isActive ? strings.users.deactivate : strings.users.activate}
          </Button>
        </form>
      </div>
      {error === undefined ? null : (
        <p role="alert" className="text-xs text-destructive" data-testid="user-error">
          {error}
        </p>
      )}
    </div>
  );
}
