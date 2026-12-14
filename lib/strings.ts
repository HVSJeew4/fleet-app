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

  // Change 002-vehicles-documents-detail.
  vehicles: {
    title: 'Vehicles',
    subtitle: 'Every truck in the fleet, and what each one is doing.',
    add: 'Add vehicle',
    edit: 'Edit vehicle',
    newTitle: 'New vehicle',
    search: 'Search registration, make, model or VIN',
    filterStatus: 'Status',
    filterType: 'Type',
    filterAll: 'All',
    empty: 'No vehicles yet. Add the first one to start tracking maintenance.',
    emptyFiltered: 'No vehicles match these filters.',
    deactivate: 'Deactivate',
    reactivate: 'Reactivate',
    // Decision D1: there is no delete. Saying why, once, is better than a
    // missing button nobody can explain.
    deactivateExplain:
      'A vehicle is never deleted. Deactivating hides it from day-to-day lists and keeps its maintenance history and costs.',
    deactivateConfirm: 'Deactivate this vehicle?',
    reactivateConfirm: 'Put this vehicle back in service?',
    saved: 'Vehicle saved.',
    fields: {
      registrationNo: 'Registration',
      make: 'Make',
      model: 'Model',
      year: 'Year',
      vin: 'VIN',
      engineNo: 'Engine number',
      vehicleType: 'Type',
      fuelType: 'Fuel',
      tankCapacityL: 'Tank capacity (l)',
      purchaseDate: 'Purchase date',
      currentOdometerKm: 'Odometer (km)',
      status: 'Status',
      notes: 'Notes',
    },
    // The odometer is maintained by a trigger on trip close (ARCHITECTURE 7).
    odometerHelp: 'Set the starting reading. After this it updates itself when trips close.',
    detail: {
      overview: 'Overview',
      documents: 'Documents',
      maintenance: 'Maintenance',
      issues: 'Issues',
      trips: 'Trips',
      refuels: 'Fuel',
      parts: 'Parts used',
      alerts: 'Alerts',
      totalCost: 'Total maintenance cost',
      costPerKm: 'Cost per km',
      economy: 'Fuel economy',
      distance: 'Distance',
      downtime: 'Downtime',
      downtimeDays: 'days',
      breakdowns: 'Breakdowns',
      openIssues: 'Open issues',
      openAlerts: 'Open alerts',
      // Decision D4. pg_cron arrives in change 005, so "never computed" is the
      // expected state, and it is not the same as "nothing wrong".
      notEvaluated: 'Not evaluated yet',
      notEvaluatedHelp: 'Alerts have not been computed for this vehicle yet.',
      lastComputed: 'Last computed',
      alertsNotComputed: 'Alerts not computed yet',
      showingLatest: 'Showing the {count} most recent of {total}.',
      viewAll: 'View all',
    },
  },

  documents: {
    title: 'Documents',
    add: 'Add document',
    renew: 'Renew',
    edit: 'Correct details',
    current: 'Current',
    superseded: 'Earlier documents',
    showSuperseded: 'Show earlier documents ({count})',
    hideSuperseded: 'Hide earlier documents',
    empty: 'No documents recorded for this vehicle.',
    // Decision D2.
    renewExplain:
      'Renewing adds a new document. The one it replaces stays on file as evidence the vehicle was covered at the time.',
    saved: 'Document saved.',
    fields: {
      docType: 'Type',
      provider: 'Provider',
      referenceNo: 'Reference',
      issueDate: 'Issued',
      expiryDate: 'Expires',
      notes: 'Notes',
    },
    docType: {
      insurance: 'Insurance',
      road_tax: 'Road tax',
      inspection: 'Inspection',
      permit: 'Permit',
      other: 'Other',
    },
    noExpiry: 'No expiry recorded',
    expiresOn: 'Expires {date}',
    expiredOn: 'Expired {date}',
  },

  // Change 003-parts-stock-ledger. Stock changes only through a movement.
  parts: {
    title: 'Parts and stock',
    newPart: 'New part',
    editPart: 'Edit part',
    searchPlaceholder: 'Search name or part number',
    allCategories: 'All categories',
    lowStockOnly: 'Low stock only',
    countOfTotal: '{count} / {total}',
    listCapped: 'Showing the first {count} parts.',
    empty: 'No parts in the catalogue yet.',
    noMatch: 'No parts match these filters.',
    columns: {
      name: 'Name',
      partNo: 'Part no.',
      category: 'Category',
      stock: 'In stock',
      minStock: 'Minimum',
      unitCost: 'Unit cost',
      supplier: 'Supplier',
      status: 'Status',
    },
    status: {
      ok: 'In stock',
      low: 'Low stock',
      out: 'Out of stock',
    },
    categories: {
      engine: 'Engine',
      brakes: 'Brakes',
      tyres: 'Tyres',
      electrical: 'Electrical',
      suspension: 'Suspension',
      transmission: 'Transmission',
      body: 'Body',
      other: 'Other',
    },
    form: {
      name: 'Part name',
      partNo: 'Part number',
      category: 'Category',
      unit: 'Unit',
      unitCost: 'Unit cost (EUR)',
      supplier: 'Supplier',
      minStock: 'Minimum stock',
      compatible: 'Compatible vehicle types',
      compatibleHint: 'Comma-separated, e.g. tractor, rigid',
      openingStock: 'Opening stock',
      openingStockHint: 'Recorded once as an opening balance. Later changes go through stock in or a stocktake.',
      stockNotEditable: 'Stock is changed with Stock in or Stocktake, not here.',
      save: 'Save part',
      cancel: 'Cancel',
      duplicatePartNo: 'A part with that part number already exists.',
    },
    detail: {
      stock: 'In stock',
      minStock: 'Minimum',
      unitCost: 'Unit cost',
      supplier: 'Supplier',
      compatible: 'Compatible with',
      movements: 'Stock movements',
      usage: 'Used in maintenance',
      movementsEmpty: 'No stock movements yet.',
      usageEmpty: 'Not used in any maintenance record yet.',
    },
    movement: {
      at: 'Date',
      type: 'Movement',
      source: 'Source',
      quantity: 'Quantity',
      unitCost: 'Unit cost',
      note: 'Supplier / reason',
      types: {
        in: 'In',
        out: 'Out',
        adjust_in: 'Adjusted up',
        adjust_out: 'Adjusted down',
        adjust: 'Adjustment',
      },
      sources: {
        opening_balance: 'Opening balance',
        stock_in: 'Stock in',
        stocktake: 'Stocktake',
        maintenance: 'Maintenance',
        reversal: 'Correction',
        import: 'Import',
      },
    },
    usage: {
      date: 'Date',
      vehicle: 'Vehicle',
      quantity: 'Quantity',
      unitCost: 'Unit cost',
      lineTotal: 'Line total',
    },
    stockIn: {
      button: 'Stock in',
      title: 'Book stock in',
      date: 'Date received',
      quantity: 'Quantity received',
      unitCost: 'Unit cost (EUR)',
      supplier: 'Supplier',
      submit: 'Book stock in',
      done: 'Stock booked in.',
    },
    stocktake: {
      button: 'Stocktake',
      title: 'Record a stocktake',
      current: 'System stock: {qty}',
      counted: 'Counted quantity',
      reason: 'Reason',
      submit: 'Record count',
      done: 'Stock adjusted by {delta}.',
      matches: 'Count matches, nothing recorded.',
      changed: 'Stock changed since you opened this. Reload and count again.',
    },
  },

  // Decision D5. A section that failed must never be mistaken for a section
  // that is empty: "no open issues" is a safety claim.
  section: {
    emptyDefault: 'Nothing recorded yet.',
    failedTitle: 'Could not load this section',
    failedBody: 'The rest of the page is fine. Try again, and tell your fleet manager if it keeps happening.',
    deniedTitle: 'Not available to you',
    deniedBody: 'Your role does not include this information.',
  },

  errors: {
    notPermitted: 'You do not have permission to do that.',
    notFound: 'That record does not exist, or you do not have access to it.',
    saveFailed: 'The change could not be saved. Try again.',
  },

  placeholder: {
    moduleTitle: 'Not built yet',
    moduleBody:
      'This screen arrives in a later change. The foundation — schema, alerts, roles and shells — is in place.',
  },
} as const;

export type Strings = typeof strings;
