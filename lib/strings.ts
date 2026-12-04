/**
 * Every user-visible string in the application.
 *
 * Change 001-foundation-auth-shell / T14. Spec NFR-05.
 *
 * CLAUDE.md UI rules: "All text in English, kept in one place so translation
 * can be added later."
 *
 * BRD 5.2 puts multi-language out of POC scope, and BRD 8 says the interface is
 * "English for the POC; designed so Italian and other languages can be added
 * later". Collecting the strings now is what makes that "designed so" true --
 * the client's drivers are "Italian and other nationalities" (BRD 6), so this
 * will be needed.
 */

export const strings = {
  app: {
    name: 'Fleet Maintenance',
    shortName: 'Fleet',
    tagline: 'Vehicle maintenance, trips and alerts in one place',
  },

  auth: {
    signInTitle: 'Sign in',
    signInSubtitle: 'Use the account your fleet manager created for you.',
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    signingIn: 'Signing in…',
    signOut: 'Sign out',
    // Deliberately does not say which of the two was wrong: telling an
    // attacker that an address exists is a free answer.
    invalidCredentials: 'That email and password do not match an account.',
    // Spec FR-37.
    accountInactive: 'This account is inactive. Ask your fleet manager to reactivate it.',
    // Spec EC-12: an auth user with no profile row.
    noProfile: 'This account is not set up yet. Ask your fleet manager to finish it.',
    emailRequired: 'Enter your email address.',
    emailInvalid: 'Enter a valid email address.',
    passwordRequired: 'Enter your password.',
    unexpectedError: 'Something went wrong signing in. Try again.',
  },

  nav: {
    dashboard: 'Dashboard',
    vehicles: 'Vehicles',
    maintenance: 'Maintenance',
    issues: 'Issues',
    trips: 'Trips and fuel',
    alerts: 'Alerts',
    parts: 'Parts and stock',
    reports: 'Reports',
    users: 'Users',
    settings: 'Settings',
    import: 'Import',
    // Spec FR-38: screens that arrive in later changes.
    comingSoon: 'Coming in a later change',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    notifications: 'Notifications',
    noAlerts: 'No open alerts',
  },

  roles: {
    owner: 'Owner',
    fleet_manager: 'Fleet Manager',
    editor: 'Editor',
    driver: 'Driver',
  },

  vehicleStatus: {
    active: 'Active',
    on_trip: 'On trip',
    in_maintenance: 'In maintenance',
    broken_down: 'Broken down',
    inactive: 'Inactive',
  },

  alertLevel: {
    ok: 'OK',
    upcoming: 'Upcoming',
    due: 'Due',
    overdue: 'Overdue',
    expired: 'Expired',
    // Spec EC-05: distinct from "ok" on purpose.
    unrecorded: 'No expiry recorded',
    noBaseline: 'No service baseline',
  },

  driver: {
    home: 'Home',
    currentVehicle: 'Current vehicle',
    noVehicle: 'No vehicle assigned',
    noOpenTrip: 'You have no trip in progress.',
    startTrip: 'Start trip',
    logRefuel: 'Log refuel',
    reportIssue: 'Report issue',
    endTrip: 'End trip',
    myHistory: 'My history',
    warnings: 'Warnings',
    noWarnings: 'No warnings for this vehicle',
    // ARCHITECTURE 8: the sync states the driver app always shows.
    syncSavedOnPhone: 'Saved on phone',
    syncSending: 'Sending…',
    syncSynced: 'Synced',
    syncFailed: 'Not sent',
    retry: 'Retry',
    outbox: 'Outbox',
  },

  common: {
    loading: 'Loading…',
    save: 'Save',
    cancel: 'Cancel',
    retry: 'Try again',
    notFoundTitle: 'Page not found',
    notFoundBody: 'That page does not exist, or you do not have access to it.',
    errorTitle: 'Something went wrong',
    errorBody: 'The page could not be loaded. Try again, and tell your fleet manager if it keeps happening.',
    backToDashboard: 'Back to dashboard',
    theme: 'Theme',
    km: 'km',
    litres: 'l',
    litresPer100Km: 'l/100km',
    currency: '€',
  },

  placeholder: {
    moduleTitle: 'Not built yet',
    moduleBody:
      'This screen arrives in a later change. The foundation — schema, alerts, roles and shells — is in place.',
  },
} as const;

export type Strings = typeof strings;
