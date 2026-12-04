'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';

import { signIn, type SignInState } from './actions';
import { strings } from '@/lib/strings';

/**
 * Login form.
 *
 * Change 001-foundation-auth-shell / T15.
 *
 * NFR-07: every control has a label, errors are associated with their field by
 * `aria-describedby`, and the form-level error is a live region so a screen
 * reader announces it rather than leaving the user wondering why nothing
 * happened.
 */

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 w-full rounded-md bg-primary font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      {pending ? strings.auth.signingIn : strings.auth.signIn}
    </button>
  );
}

export function LoginForm({
  next,
  initialError,
}: {
  next?: string;
  initialError?: string;
}) {
  const [state, formAction] = useActionState<SignInState, FormData>(signIn, {
    ...(initialError === undefined ? {} : { error: initialError }),
  });

  const emailError = state.fieldErrors?.email;
  const passwordError = state.fieldErrors?.password;

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {next === undefined ? null : <input type="hidden" name="next" value={next} />}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm font-medium">
          {strings.auth.email}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={emailError !== undefined}
          aria-describedby={emailError === undefined ? undefined : 'email-error'}
          className="h-11 rounded-md border border-input bg-background px-3 text-base"
        />
        {emailError === undefined ? null : (
          <p id="email-error" className="text-sm text-destructive">
            {emailError}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          {strings.auth.password}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={passwordError !== undefined}
          aria-describedby={passwordError === undefined ? undefined : 'password-error'}
          className="h-11 rounded-md border border-input bg-background px-3 text-base"
        />
        {passwordError === undefined ? null : (
          <p id="password-error" className="text-sm text-destructive">
            {passwordError}
          </p>
        )}
      </div>

      {state.error === undefined ? null : (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {state.error}
        </p>
      )}

      <SubmitButton />
    </form>
  );
}
