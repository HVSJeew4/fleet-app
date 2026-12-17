'use client';

import { useActionState, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { UserRole } from '@/lib/db';
import { strings } from '@/lib/strings';

import { addPerson } from '../actions';
import type { UserActionState } from '../schema';

/** Add a profile for an existing login (fn_add_profile). Change 010 / T9. Spec FR-17. */
export function AddPersonDialog({ roles }: { roles: readonly UserRole[] }) {
  const a = strings.users.add;
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<UserRole>('driver');
  const [state, formAction, pending] = useActionState<UserActionState, FormData>(
    addPerson,
    {},
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="user-add">{a.button}</Button>
      </DialogTrigger>
      <DialogContent>
        <form action={formAction} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{a.title}</DialogTitle>
            <DialogDescription>{a.help}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="user-email">{a.email}</Label>
            <Input
              id="user-email"
              name="email"
              type="email"
              autoComplete="off"
              data-testid="user-add-email"
            />
            {state.fieldErrors?.email ? (
              <p className="text-xs text-destructive">{state.fieldErrors.email}</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="user-name">{a.fullName}</Label>
            <Input id="user-name" name="full_name" data-testid="user-add-name" />
            {state.fieldErrors?.full_name ? (
              <p className="text-xs text-destructive">{state.fieldErrors.full_name}</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="user-role">{a.role}</Label>
            <input type="hidden" name="role" value={role} />
            <Select value={role} onValueChange={(r) => setRole(r as UserRole)}>
              <SelectTrigger id="user-role" data-testid="user-add-role">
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
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="user-phone">{a.phone}</Label>
            <Input id="user-phone" name="phone" type="tel" inputMode="tel" />
          </div>

          {state.error === undefined ? null : (
            <p
              role="alert"
              data-testid="user-add-error"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          )}
          {state.ok === true ? (
            <p
              role="status"
              data-testid="user-add-done"
              className="text-sm text-status-ok"
            >
              {state.message}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {a.cancel}
            </Button>
            <Button type="submit" disabled={pending} data-testid="user-add-submit">
              {pending ? strings.common.loading : a.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
