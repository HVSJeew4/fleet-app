# Proposal: Issue reporting and the issue workflow

**Created:** 2026-12-15
**Status:** ✅ Approved
**Builds on:** 005-driver-trips-offline (stacked until 003, 004 and 005 merge)

## Problem

Build plan step 4 (ARCHITECTURE §15) ends with issues. A driver still cannot
report a breakdown or a minor fix from the phone (BRD FR-BRK-01 … 03). The
Fleet Manager has no screen for working an issue through Reported,
Acknowledged, In Progress and Resolved (FR-BRK-05). The vehicle page lists a
truck's issues read-only, and the "Issues" console menu item is still a
placeholder. Two of the four BRD §9 journeys depend on this:

- the mid-trip breakdown;
- the minor driver fix.

Already in place:

- the `issues` table;
- RLS: console roles read, and Fleet Manager and Editor write. A driver can
  insert, and read only their own issues;
- `fn_sync_vehicle_status`: an open Major or Vehicle Stopped issue sets the
  truck to `broken_down`;
- `fn_alert_on_issue`: a Major or Vehicle Stopped issue raises an
  `issue_reported` alert (FR-BRK-04). Resolving the issue clears it;
- from 004, saving a repair linked to an issue resolves the issue (FR-BRK-06).

Gaps found while reading the code:

1. **`issues_driver_insert` checks only `reported_by = auth.uid()`.** A driver
   can file an issue against any vehicle id, including one they have never
   driven.
2. **Nothing guards the status workflow.** A console user can move an issue
   backwards, for example from Resolved to Reported. A driver can insert an
   issue already marked `resolved`, which skips the Fleet Manager's alert
   entirely.
3. **FR-BRK-03 is not settled.** Nothing decides what a "fixed by driver"
   issue becomes. Journey 2 says "it is saved to the vehicle history with no
   action needed".

## Proposed Solution

### Driver: Report issue (`/driver`, outbox kind `issue`)

The "Report issue" button on Home is enabled while a trip is open,
including a trip started offline. The screen asks for:

- **category**: the maintenance categories dropdown;
- **severity**: Minor, Major or Vehicle Stopped, as three large buttons;
- **description**: required;
- **location**: typed text, such as a town or highway;
- **odometer**: a numeric keypad, prefilled from the trip start;
- **"I fixed it"**: a toggle that shows what was done and the cost.

The report is saved to the 005 outbox with a client UUID and the time on the
phone. It syncs through an idempotent `reportIssue` action, which ignores a
duplicate id. If it is refused, the outbox shows the refusal, as for trips.

**My history** gains a "My issues" list, showing each issue's severity,
status and date (FR-USR-04 "view own submissions").

### Console: Issues (`/app/issues`, `features/issues`)

- **The board** groups issues by status: Reported, Acknowledged, In Progress
  and Resolved (ARCHITECTURE §9.1 "Issues board (by status)"). It can be
  filtered by vehicle and severity. Vehicle Stopped issues come first, then
  Major. Resolved shows the last 30 days.
- **Issue detail** shows every field, the reporter, the trip and the
  vehicle, with these status actions for the Fleet Manager and the Editor:
  - Acknowledge;
  - Start work;
  - Resolve;
  - **Log repair**, which opens the 004 maintenance form with this issue
    preselected. Saving a repair resolves the issue (FR-BRK-06).
- The vehicle page's issues section links each row to the issue detail page.
- The "Issues" menu item goes live.

### Database (migration 0017)

- **Driver inserts are tied to their trip.** The issue's `trip_id` must be one
  of the driver's own trips, on the same vehicle. The trip must be open, or
  this must be a replay of the same issue id, as in 0016.
- **Forward-only status, enforced by a trigger.** The status order is
  Reported, Acknowledged, In Progress, Resolved. A status can skip forward but
  never move back. A driver's insert must start at `reported`, or `resolved`
  under the FR-BRK-03 rule below.
- **FR-BRK-03 rule**: see open question 1.

## Scope

**In:**

- the driver Report issue screen, the outbox kind and the action;
- "My issues" in the driver's history;
- the console issues board, the issue detail page and the status actions;
- the "Log repair" link from an issue;
- migration 0017 with pgTAP tests, plus Vitest and Playwright coverage of
  journeys 1 and 2 (BRD §9).

**Out:**

- the alerts inbox and acknowledging alerts (step 5);
- photos and attachments (out of POC scope);
- reopening a resolved issue: report a new one instead;
- editing issue text from the console. Only the status changes here.
  A small edit form can come later if the client asks.

**Added by decision 3:** a console "New issue" form for the Fleet Manager and
the Editor, for any vehicle.

## Impact

- **Files:**
  - `features/issues` (schema, actions, queries, components);
  - `app/app/issues/*`;
  - a new screen and outbox kind in `features/trips/components/driver/*`;
  - `offline/outbox-core.ts`;
  - `lib/strings.ts`;
  - `components/nav/nav-config.ts`;
  - the maintenance form gains an `?issue=` prefill;
  - `tests/e2e/issues.spec.ts`.
- **Data model:** no new tables. 0017 adds policy and trigger changes only.
- **Dependencies:** none.
- **Complexity:** medium. It reuses 005's outbox and 004's form.
- **Risk:** low to medium. The status guard is the only new behaviour that
  touches rows written by other features. The resolve trigger from 004 must
  still pass it.

## Open Questions

1. **Driver-fixed issues (FR-BRK-03).** Proposal: only a **Minor** issue can be
   marked "fixed by driver". It is saved directly as `resolved`, matching
   journey 2. A Major or Vehicle Stopped issue always starts at `reported`, so
   the Fleet Manager always gets the alert, even if the driver says it is
   fixed.
2. **Manual resolve.** Proposal: the Fleet Manager and the Editor may resolve
   an issue without a repair record, for example for a false alarm. The other
   route is to require a repair record to close any Major or Vehicle Stopped
   issue.
3. **Reporting without an open trip.** Proposal: drivers report only during a
   trip, as FR-BRK-01 says, so the issue is always tied to a trip and a
   vehicle. Between trips the driver calls the manager, who can log the issue
   from the console.

## Decisions (2026-12-15)

1. Only a **Minor** issue may be marked fixed by the driver. It is saved as
   `resolved`. A Major or Vehicle Stopped issue always starts at `reported`.
2. The Fleet Manager and the Editor may resolve any issue without a repair
   record. "Log repair" stays the normal route.
3. Drivers report during an open trip. The Fleet Manager and the Editor also
   get a console "New issue" form for any vehicle.
4. Party panel skipped.

Found while planning: the live seed holds 36 Minor fixed-by-driver issues
still at `reported`. Decision 1 means they should be `resolved`, so 0017
carries a one-time update of exactly those rows. The live apply needs the
user's explicit go-ahead.
