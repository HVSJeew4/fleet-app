# Spec: Issue reporting and the issue workflow

**Change:** 006-issue-reporting
**Created:** 2026-12-15
**Proposal:** proposal.md (approved 2026-12-15, decisions 1–4)

## Overview

This change lets drivers report issues from the phone, online or offline,
during a trip. The Fleet Manager and the Editor work each issue through its
statuses: Reported, Acknowledged, In Progress and Resolved. BRD sources:
FR-BRK-01 … 06, FR-USR-04, and journeys 1 and 2 in §9.

The rules already in place are not repeated here:

- the vehicle status rule (`broken_down`);
- the issue alert (FR-BRK-04);
- resolve-on-repair (FR-BRK-06).

## Requirements

### Functional Requirements

**Database (migration 0017)**

- **FR-1 Driver inserts are tied to their trip.** `issues_driver_insert` is
  replaced. It keeps `reported_by = auth.uid()` and adds
  `auth_issue_trip_ok(trip_id, vehicle_id, id)`, a security definer helper. It
  is true when either:
  - the trip is the driver's own, on that vehicle, and `open`; or
  - an issue with this id, reported by this driver, already exists (a replay;
    the policy runs before ON CONFLICT).

  A null `trip_id` is refused for drivers.
- **FR-2 Driver-fixed rule (decision 1).** A BEFORE INSERT trigger,
  `fn_guard_issue_insert`, applies to every role:
  - `fixed_by_driver` with a severity other than `minor` raises 22023,
    "only a minor issue can be fixed by the driver";
  - `fixed_by_driver` and `minor` sets `status = 'resolved'`;
  - for a caller whose role is `driver`, any other insert gets
    `status = 'reported'`. A driver can never insert an issue as acknowledged,
    in progress or resolved, except through the rule above.
  - Console roles keep the default (`reported`). The seed (no auth context) is
    unaffected.
- **FR-3 Forward-only status.** A BEFORE UPDATE OF status trigger,
  `fn_guard_issue_status`, raises 22023, "issue status cannot move backwards",
  when the rank of the new status is lower than the old one. The rank order is
  reported 1, acknowledged 2, in_progress 3, resolved 4. A status may skip
  forward. The 004 resolve-on-repair update is forward, so it still passes.
- **FR-4 One-time data fix.** Live issues where `fixed_by_driver` is true,
  `severity` is `minor` and `status` is `reported` are set to `resolved`. There
  are 36 at planning time. The same rule is applied in `supabase/seed.sql`, so
  `db reset` agrees. No other row is changed.

**Driver (outbox kind `issue`)**

- **FR-5 `reportIssue` action.** The order is the same as 005: the driver role
  check, then Zod, then the write.
  - The action reads the trip (`id, vehicle_id, status`) under the session. If
    the trip is missing, it returns `tripClosed`. A closed trip is left to the
    database (FR-1): it accepts a replay of the driver's own issue id (EC-3)
    and refuses a new report with 42501, which maps to `tripClosed`.
    (Amended during build: the original wording refused every closed trip in
    the action, which made EC-3 impossible.)
  - It upserts the issue by client `id` with ignore-duplicates.
  - `vehicle_id` comes from the trip, and `reported_by` from the session.
  - Error mapping: 42501 → `tripClosed`, 22023 → `invalid`, anything else →
    `unexpected`.
- **FR-6 `reportIssueSchema`.** Shared by the form and the action (CLAUDE.md
  rule 4).

  | Field | Rule |
  |---|---|
  | `id` | uuid |
  | `trip_id` | uuid |
  | `reported_at` | ISO with offset |
  | `category` | maintenance_category |
  | `severity` | minor, major or vehicle_stopped |
  | `description` | 1–1000 chars, trimmed |
  | `location_text` | ≤ 120, optional |
  | `odometer_km` | int ≥ 0, optional |
  | `fixed_by_driver` | boolean |
  | `driver_fix_notes` | ≤ 500, optional |
  | `driver_cost` | EUR ≥ 0, optional |

  A refine refuses `fixed_by_driver` unless `severity = 'minor'`.
- **FR-7 Report issue screen.** Enabled on Home only with an effective open
  trip; it replaces the disabled 005 button.
  - Fields:
    - category dropdown;
    - severity as three large buttons, coloured green, amber and red;
    - description;
    - location;
    - odometer (numeric keypad, prefilled from the trip's start odometer);
    - an "I fixed it" toggle, shown only for Minor. It reveals the notes and
      the cost.
  - Saving enqueues kind `issue` with `tripId` set to the effective trip, then
    returns to Home.
  - The outbox treats `issue` like `refuel`: it waits behind the trip's queued
    start, and `effectiveTrip` ignores it.
- **FR-8 My issues.** The driver snapshot gains `issues`: the driver's own 20
  latest issues (id, reported_at, severity, status, category, description),
  read through `issues_driver_select`. My history shows them under the trips:
  date, severity badge, status and description. Issues still in the outbox
  show "Saved on phone".

**Console (`/app/issues`)**

- **FR-9 Board.** Four columns: Reported, Acknowledged, In Progress, Resolved.
  - Resolved shows only the last 30 days.
  - Each column is sorted by severity (vehicle_stopped, then major, then minor)
    and then by `reported_at` descending, with at most 50 cards. The header
    shows the true count.
  - Filters `?vehicle=<id>&severity=<s>` are applied in the query.
  - Each card shows the registration, the severity badge, the category, the
    description (2 lines), the reporter's name (from `v_user_names`; "Unknown"
    when hidden) and the reported time. It links to the detail page.
  - Readable by every console role.
- **FR-10 Issue detail** `/app/issues/[id]`.
  - Shows every field, plus the vehicle link, the reporter, the trip start
    time (if any), the driver fix notes and cost, and the linked maintenance
    records.
  - For the Fleet Manager and the Editor:
    - the next status actions: Acknowledge (from reported), Start work (from
      reported or acknowledged), and Resolve (from any unresolved status);
    - Log repair, a link to `/app/maintenance/new?vehicle=<v>&issue=<id>`.
  - The Owner sees no actions.
- **FR-11 `setIssueStatus` action** (a form action taking `id` and `status`
  fields).
  - Fleet Manager and Editor only.
  - Zod: the target is one of acknowledged, in_progress or resolved.
  - It runs an update with `.select('id')`:
    - 0 rows → `notFound`;
    - 22023 → `invalidTransition`.
  - It revalidates `/app/issues`, the detail page and the vehicle page.
- **FR-12 New issue** `/app/issues/new`, for the Fleet Manager and the Editor
  (decision 3).
  - A vehicle select (any non-inactive vehicle), then category, severity,
    description, location, odometer, and `reported_at` (defaults to now).
  - No trip and no driver fix.
  - `createIssue` sets `reported_by` from the session, then redirects to the
    detail page.
  - It uses the same `consoleIssueSchema` on the form and in the action.
- **FR-13 Log repair prefill.** `/app/maintenance/new?issue=<id>` preselects
  that issue in the 004 form. It applies only when the issue belongs to the
  preselected vehicle and is visible to the caller.
- **FR-14 Links and nav.**
  - The vehicle page issues section links each row to `/app/issues/[id]`.
  - The "Issues" nav item is marked built.
- **FR-15 Strings.** Every label lives in `lib/strings.ts`.

### Non-Functional Requirements

- **NFR-1** No service-role key. Every write runs under the caller's session.
- **NFR-2** Driver targets are at least 48 px, and the odometer uses
  `inputMode="numeric"`.
- **NFR-3** No `any`. Types are regenerated after 0017.
- **NFR-4** 0017 is reversible; the header gives the SQL. FR-4's data fix is
  not reversed: resolved minor fixes are the intended state.

## Acceptance Criteria

**pgTAP (`supabase/tests/120_issues.sql`)**

- [ ] **AC-1** A driver reporting on their own open trip and its vehicle
  inserts 1 row with status `reported`.
- [ ] **AC-2** A driver is refused with 42501 when:
  - the vehicle is not the trip's;
  - the trip is another driver's;
  - `trip_id` is null;
  - the trip is closed.
- [ ] **AC-3** Replaying the same issue id with `on conflict (id) do nothing`
  after the trip has closed is accepted, and the row count stays at 1.
- [ ] **AC-4** A driver inserting minor + `fixed_by_driver` gets `resolved`.
  The same insert with major raises 22023. A driver inserting with status
  `acknowledged` gets `reported`.
- [ ] **AC-5** As the Fleet Manager:
  - reported → in_progress is accepted (a skip);
  - in_progress → acknowledged raises 22023;
  - resolved → reported raises 22023.
- [ ] **AC-6** Saving a repair linked to an acknowledged issue still sets it
  to `resolved` (004 trigger plus the guard).
- [ ] **AC-7** A driver-reported Vehicle Stopped issue sets the vehicle to
  `broken_down` and raises one open `issue_reported` alert. Resolving it
  returns the vehicle to `on_trip` and clears the alert.

**Data fix (T3)**

- [ ] **AC-8** After the apply:
  - 0 issues are `fixed_by_driver` + `minor` + `reported`;
  - `resolved` has gone up by exactly the number counted before;
  - every other status count is unchanged.

**Vitest**

- [ ] **AC-9** `reportIssueSchema` refuses a fix on a major issue, an empty
  description and a negative cost. `consoleIssueSchema` refuses a missing
  vehicle.
- [ ] **AC-10** Actions:
  - `reportIssue` returns `forbidden` for a non-driver;
  - `reportIssue` takes `vehicle_id` from the trip read;
  - `reportIssue` upserts with ignore-duplicates on `id`;
  - `setIssueStatus` returns `forbidden` for the Owner and the driver;
  - `setIssueStatus` maps 22023 to `invalidTransition` and 0 rows to
    `notFound`;
  - `createIssue` sets `reported_by` from the session.
- [ ] **AC-11** The outbox sends kind `issue` through `reportIssue`, keeps it
  FIFO behind a queued start, and `effectiveTrip` ignores it.

**Playwright (`tests/e2e/issues.spec.ts`, driver3 and the Fleet Manager)**

- [ ] **AC-12 Journey 1, mid-trip breakdown.**
  1. Driver3 starts a trip and reports a Vehicle Stopped issue.
  2. The Fleet Manager finds it in Reported on the board and acknowledges it.
     It moves to Acknowledged, and the vehicle page shows the status as Broken
     down.
  3. Log repair opens the maintenance form with this issue preselected (the
     test does not save it).
  4. Back on the issue, Resolve. The issue is Resolved, and the vehicle shows
     On trip.
  5. Driver3 ends the trip.
- [ ] **AC-13 Journey 2, minor driver fix.** Driver3, during a trip, reports a
  Minor tyres issue with "I fixed it", notes and a cost of 25. My issues shows
  it as Resolved. The Fleet Manager's board shows it in Resolved, and the
  detail page shows cost €25.00.
- [ ] **AC-14 Offline report.** With the phone offline, the driver reports an
  issue. The outbox shows it "Saved on phone". After reconnecting it is Synced
  within 15 s, and My issues lists it.
- [ ] **AC-15 Console create and permissions.**
  - The Fleet Manager creates a Minor issue via New issue. It appears in
    Reported, and is then resolved.
  - The Owner sees the board and the detail page with no action buttons, and
    `/app/issues/new` redirects the Owner away.

**Gate**

- [ ] **AC-16** These all pass:
  - lint, typecheck and Vitest;
  - `db:test`, including 120;
  - e2e run serially;
  - `npm run build`.

## Edge Cases

- **EC-1** A queued issue whose trip start is refused waits behind the failed
  start (005 FIFO). Removing the start leaves the issue failed on its next
  send (`tripClosed`). The driver removes it too.
- **EC-2** The Fleet Manager clicks Acknowledge on an issue already resolved by
  a repair in another tab. The update raises 22023, the action returns
  `invalidTransition`, and the message tells them to reload.
- **EC-3** A driver loses the response to a report and replays it after ending
  the trip. FR-1's replay branch accepts it, and ignore-duplicates means
  nothing changes.
- **EC-4** An issue's vehicle is inactive. The board still lists it, and New
  issue does not offer that vehicle.

## Dependencies

- 005 (outbox, driver app, snapshot) and 004 (maintenance form,
  `v_user_names`). The branch is stacked on 005.

## Notes

- E2E runs as driver3, so it never races `driver.spec.ts` (driver4).
- Journey 1 in e2e resolves manually rather than saving a repair. A repair
  linked to an issue cannot be deleted (004 D3), so saving one would leave a
  permanent row on live data on every run.
