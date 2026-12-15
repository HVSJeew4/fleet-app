# 006: Issue reporting and the issue workflow

> **Stacked on #005** (`specclaw/005-driver-trips-offline`), which is stacked
> on #004 and #003. Review this PR against the 005 branch. Once the PRs below
> it merge, it will be re-pointed at `main`.

## What it does

Build plan step 4, the issues half. Drivers report breakdowns and minor fixes
from the phone, online or offline, during a trip. The Fleet Manager and the
Editor work each issue through Reported → Acknowledged → In Progress →
Resolved. Covers BRD FR-BRK-01 … 06, plus journeys 1 and 2 in §9.

**Driver (`/driver`)**

- **Report issue** is enabled while a trip is open. The driver enters:
  - category;
  - severity (Minor, Major or Vehicle Stopped);
  - description;
  - location;
  - odometer.

  For a Minor issue, an "I fixed it" switch adds notes and the cost.
- Reports go through the 005 outbox with a client UUID. If a report is sent
  twice, the second copy is ignored.
- **My history** now includes "My issues". An issue still waiting on the
  phone shows as "Saved on phone".
- **Fix:** screen changes no longer freeze when the signal drops during a
  page refresh. The screen now lives in React state, mirrored to `?s=`.

**Console (`/app/issues`)**

- **Board:** four status columns with vehicle and severity filters. Each
  column shows the worst severity first, with true counts. The Resolved
  column covers the last 30 days.
- **Issue detail:**
  - every field, the reporter, the trip, and any linked repairs;
  - Acknowledge, Start work and Resolve buttons for the Fleet Manager and the
    Editor;
  - a **Log repair** link that opens the 004 maintenance form with the issue
    preselected.
- **New issue:** a form for the Fleet Manager and the Editor, for any active
  vehicle.
- The Owner can read the board and the detail page but sees no actions.
- The Issues menu item is now live. Issue rows on the vehicle page link to
  the detail page.

## Database: migration 0017 (applied live)

- **Driver reports:** a driver can only report against their own open trip on
  that vehicle. A re-sent report is still accepted after the trip ends. Before
  this change, a driver could file an issue against any vehicle id.
- **New issues:** a trigger refuses "fixed by driver" on anything but a Minor
  issue. A fixed Minor issue is saved as `resolved`. Any other driver report
  starts at `reported`.
- **Status changes:** a trigger allows status to move forward only. Skipping
  ahead is allowed; moving back raises 22023. The 004 resolve-on-repair still
  works.
- **One-time data fix:** 36 seeded Minor fixed-by-driver issues moved from
  `reported` to `resolved`. The audit log confirms only those rows changed: no
  vehicle or alert rows. `seed.sql` now matches.
- **Test fixture change:** `040_rls_trips_issues.sql` now gives its driver an
  open trip before the issue insert.

## Verification (`verify-report.md`: PASS, 16 of 16 criteria)

| Gate | Result |
|---|---|
| lint, typecheck | clean |
| Vitest | 339/339 |
| pgTAP (live) | 226/226 (includes `120_issues`, 23 assertions) |
| Playwright | 53 passed, 0 failed, run serially on a production build. `issues.spec` passes 4/4: breakdown journey, minor driver fix (€25.00), offline report ("Saved on phone" → "Synced"), and console create with the Owner read-only. |
| next build | OK |

## Follow-ups

- 005's `logRefuel` should also let the database decide on a closed trip, as
  `reportIssue` now does. That needs a replay branch in the refuel policy.
- Login shows a Supabase Auth rate-limit error as "email and password do not
  match". It should say "too many attempts".
- Run e2e against a production build with one worker. Multi-user journeys are
  unreliable on the dev server.
- The e2e journeys add trips and issues on live data for Demo Driver C. Each
  journey resolves its own issues. Nothing is deleted.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
