# Design: Issue reporting and the issue workflow

**Change:** 006-issue-reporting
**Created:** 2026-12-15

## Technical Approach

This change reuses three things already built:

- 005's outbox, driver app and snapshot, for the phone side;
- 004's maintenance form and `v_user_names`, for the repair link and the
  reporter names;
- the existing issue triggers, for the vehicle status and the alerts.

The new rules go in Postgres as two guard triggers and one policy helper. The
UI only reflects them.

## Migration 0017: decisions

**D1. `auth_issue_trip_ok(p_trip_id, p_vehicle_id, p_issue_id)`.**

This is a security definer SQL function, built on the same pattern as 0016's
`auth_vehicle_startable`. It returns true when either:

```
exists own open trip with that id and that vehicle
or exists issue p_issue_id with reported_by = auth.uid()
```

A null `p_trip_id` makes the first branch false. `issues_driver_insert` is
dropped and recreated in 0017 as:

```
auth_is_active() and auth_role() = 'driver' and reported_by = auth.uid()
and auth_issue_trip_ok(trip_id, vehicle_id, id)
```

**D2. `fn_guard_issue_insert` (BEFORE INSERT, all roles).**

This is security invoker; it only inspects `NEW`.

1. If `fixed_by_driver` is set and `severity` is not `minor`, raise 22023.
2. If `fixed_by_driver` is set, `status := 'resolved'`.
3. Otherwise, if `auth_role() = 'driver'`, `status := 'reported'`.

`auth_role()` is null for the seed and for the Management API scripts, so
those keep their explicit statuses.

The order with the AFTER triggers is as follows:

- `issues_alert` sees `resolved` and clears an alert that doesn't exist yet,
  which does no harm;
- `issues_sync_vehicle_status` sees a non-blocking issue.

**D3. `fn_guard_issue_status` (BEFORE UPDATE OF status).**

A helper, `issue_status_rank(issue_status) returns int`, is immutable SQL. The
guard raises 22023 when the new status ranks below the old one. It runs for
every role, including security definer callers, so a later function cannot
move an issue backwards either.

**D4. The data fix runs inside the migration, after the triggers exist.**

```
update issues set status = 'resolved'
where fixed_by_driver and severity = 'minor' and status = 'reported';
```

This is forward-only, so it passes D3. The AFTER triggers:

- clear alerts (none exist for minor issues);
- re-derive the vehicle status. Minor issues never block, so no status changes.

Expected: 36 rows. `supabase/seed.sql` is edited so the same rows are seeded
as `resolved`. The seed is not a migration.

## Application

**D5. Outbox kind `issue`.**

- Add `issue: ReportIssueInput` to `OutboxPayloads`.
- Add the `issue` case to `send()`.
- `effectiveTrip` already ignores every kind except `start` and `end`. Verify
  that, and add a test.
- The `Senders` map gains `issue: reportIssue`.

**D6. Snapshot `issues`.** `driverSnapshot` adds a query:

```
from('issues').select(...).eq('reported_by', driverId).order('reported_at', desc).limit(20)
```

RLS already limits a driver to their own issues. The explicit filter keeps the
intent readable.

**D7. Board query.** There is one query per column, run with `Promise.all`.
Each one has:

- the status filter;
- the shared vehicle and severity filters;
- for resolved only, `reported_at >= now - 30d`;
- `.order('severity', { ascending: false })`, which is enum order: minor <
  major < vehicle_stopped, so descending puts the worst first;
- then `reported_at desc`;
- `.limit(50)`, with `count: 'exact'`.

The cards embed `vehicles(registration_no)`. Reporter names come from one
`userNames(ids)` call, the 004 helper.

**D8. Status actions.**

- The detail page computes the allowed next actions from the current status,
  for display only. The database is the guard.
- `setIssueStatus` uses `authorizeRole(ISSUE_WRITE_ROLES = ['fleet_manager','editor'])`.

**D9. Log repair prefill.**

- `app/app/maintenance/new/page.tsx` reads `?issue=`.
- `maintenanceFormOptions(vehicleId)` already loads that vehicle's open
  issues. If the param matches one of them, pass `issueId` to
  `MaintenanceForm`.
- `MaintenanceForm` gets an optional `issueId` prop, used as the
  `issue_id` default when there is no saved record.

**D10. Console create.**

- The vehicle options query is
  `vehicles.select('id, registration_no').neq('status','inactive')`.
- `consoleIssueSchema` lives in `features/issues/schema.ts`. It is used as a
  FormData parser in the same style as maintenance.

## File Changes Map

| File | Action | Notes |
|---|---|---|
| supabase/migrations/0017_issue_workflow.sql | create | D1–D4 |
| supabase/tests/120_issues.sql | create | AC-1 … AC-7 |
| supabase/seed.sql | edit | Minor driver fixes seeded as `resolved` |
| lib/database.types.ts, lib/db.ts | regenerate / edit | `IssueRow`, `IssueSeverity`, `IssueStatus` aliases |
| lib/auth.ts | edit | `ISSUE_WRITE_ROLES` |
| lib/strings.ts | edit | `issues.*`, `driver.issue*` |
| features/issues/schema.ts (+ test) | create | reportIssueSchema, consoleIssueSchema, status schema |
| features/issues/actions.ts (+ test) | create | reportIssue, setIssueStatus, createIssue |
| features/issues/queries.ts | edit | issueBoard, getIssue, issueVehicleOptions (keep recentIssues) |
| features/issues/components/* | create / edit | board, card, detail, status-actions, new-issue-form; issues-section row links |
| app/app/issues/page.tsx, [id]/page.tsx, new/page.tsx | create | FR-9, FR-10, FR-12 |
| app/app/maintenance/new/page.tsx, maintenance-form.tsx | edit | D9 |
| components/nav/nav-config.ts | edit | `built: true` |
| offline/outbox-core.ts (+ test), offline/use-outbox.ts | edit | D5 |
| features/trips/types.ts, driver-queries.ts | edit | D6 |
| features/trips/components/driver/report-issue-screen.tsx, home-screen.tsx, history-screen.tsx, driver-app.tsx | create / edit | FR-7, FR-8 |
| tests/e2e/issues.spec.ts | create | AC-12 … AC-15 |

## Key Decisions

- **Guards are triggers, not RLS.** RLS can't compare `OLD` with `NEW`
  status, and the forward-only rule must also bind security definer functions.
- **Silent forcing for driver inserts.** A driver's status is forced rather
  than refused (D2.3). The client never sends a status, and an offline item
  must not fail on a field the driver never saw. The fixed-on-major case
  raises an error because it is a real contradiction, and the form already
  prevents it.
- **No issue edit form.** As scoped in the proposal.

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| The D3 guard breaks an existing path that moves status backwards | Low | Grep found none. The pgTAP dry run covers all suites. |
| The data fix touches more than the expected 36 rows | Low | Count before. The update's own WHERE clause is narrow. Before and after snapshots are taken per status (AC-8). |
| e2e races driver.spec on the same driver | Medium | issues.spec uses driver3. Run serially. |
| Leaving an issue open on live data after a failed e2e run | Medium | Each journey resolves its own issue. A failed run leaves a resolvable issue, not a permanent row. |

## Grounding sources

- `docs/BRD.md`:
  - FR-BRK-03: "Minor issues fixed by the driver, such as a flat tyre, are
    logged with what was done and any cost". With journey 2's "saved to the
    vehicle history with no action needed", this grounds D2.
  - FR-BRK-05: "Each issue moves through statuses: Reported, Acknowledged, In
    Progress, Resolved". This grounds D3.
- `docs/ARCHITECTURE.md`:
  - §9.1: "Issues board (by status)". This grounds FR-9.
  - §6.2 matrix, Issues: Owner "Read", Fleet Manager and Editor "Read, write",
    Driver "Create; read own". This grounds FR-10, FR-11 and FR-12.
- `CLAUDE.md` rule 7: "Driver writes go through the offline outbox with a
  client UUID". This grounds D5.
- `supabase/migrations/0007_rls.sql`: `issues_driver_insert` checks only
  `reported_by`. That is the reason for D1.
- `supabase/migrations/0016_driver_trips.sql`: the replay branch pattern that
  D1 follows.
