import type { Metadata } from 'next';

import { LoginForm } from './login-form';
import { strings } from '@/lib/strings';

export const metadata: Metadata = {
  title: `${strings.auth.signInTitle} — ${strings.app.name}`,
};

/**
 * Change 001-foundation-auth-shell / T15. Spec FR-32, FR-37.
 *
 * The middleware redirects here with ?error=inactive or ?error=no-profile when
 * it signs someone out mid-session, so the reason survives the redirect
 * instead of dumping them at a blank form.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;

  const initialError =
    params.error === 'inactive'
      ? strings.auth.accountInactive
      : params.error === 'no-profile'
        ? strings.auth.noProfile
        : undefined;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{strings.app.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{strings.app.tagline}</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <h2 className="text-lg font-semibold">{strings.auth.signInTitle}</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">
            {strings.auth.signInSubtitle}
          </p>

          <LoginForm next={params.next} initialError={initialError} />
        </div>
      </div>
    </main>
  );
}
