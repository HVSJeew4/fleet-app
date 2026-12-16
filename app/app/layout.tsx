import { requireRole, CONSOLE_ROLES } from '@/lib/auth';
import { Sidebar } from '@/components/nav/sidebar';
import { UserMenu } from '@/components/nav/user-menu';
import { navItemsForRole } from '@/components/nav/nav-config';
import { bellCounts } from '@/features/alerts/queries';

/**
 * Console shell.
 *
 * Change 001-foundation-auth-shell / T16. Spec FR-38, FR-39, FR-41.
 *
 * ARCHITECTURE 9.1: "information-dense, with a left sidebar, data tables with
 * filters, and a vehicle detail page as the hub."
 *
 * requireRole here is belt-and-braces with the middleware. A layout that
 * assumes the middleware ran is a layout that leaks the first time someone
 * changes the matcher.
 */
export default async function ConsoleLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireRole(CONSOLE_ROLES);
  const items = navItemsForRole(user.profile.role);
  const bell = await bellCounts();

  return (
    <div className="flex min-h-dvh">
      {/* Change 008 FR-8: a printed report is the page, not the console chrome. */}
      <div className="contents print:hidden">
        <Sidebar items={items} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 print:hidden items-center justify-between gap-4 border-b border-border bg-card px-4">
          <p className="truncate text-sm font-semibold tracking-tight md:hidden">
            Fleet Maintenance
          </p>
          <div className="hidden md:block" />
          <UserMenu fullName={user.profile.full_name} role={user.profile.role} bell={bell} />
        </header>

        {/* pb-20 on phones clears the fixed bottom bar. */}
        <main className="min-w-0 flex-1 overflow-x-hidden p-4 pb-20 md:p-6 md:pb-6">
          {children}
        </main>
      </div>
    </div>
  );
}
