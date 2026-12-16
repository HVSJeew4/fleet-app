# Demo script

A walk through the four POC success criteria (BRD §13) on the demo data, in
about 20 minutes. Use a desktop browser for the console and a phone, or a
narrow browser window, for the driver app.

## Accounts

The password is whatever was set with `npm run db:passwords`. It is not in
this repository.

| Account | Role | Use it for |
|---|---|---|
| `owner@demo.invalid` | Owner | Journey 4 (dashboard), and undoing an import |
| `manager@demo.invalid` | Fleet Manager | Journeys 1 and 3; import, users, settings |
| `editor@demo.invalid` | Editor | Optional: shows what a data-entry clerk can and cannot do |
| `driver3@demo.invalid` | Driver | Journey 2 (no trip in progress, so they can start one) |

`driver1` and `driver2` are mid-trip in the seed; use either to show ending a
trip.

## Before you start

- Sign in once as each account, so nothing waits on a cold start.
- Keep `docs/samples/import-sample.xlsx` at hand for journey 1.
- The sample's vehicles start with `SAMPLE-`. If an earlier demo left them
  imported, sign in as the Owner, open **Import**, and press **Undo** on that
  run first.

## 1. "All 50+ vehicles and the existing Excel history are loaded"

As the **Fleet Manager**:

1. Open **Vehicles**: 50 trucks, each with its documents, maintenance history
   and status. Open one to show the vehicle page as the hub.
2. Open **Import** and press **Download template**. Show the Instructions
   sheet: every column, whether it is required, and the allowed values.
3. Choose `import-sample.xlsx` and press **Check file**. Nothing is saved yet:
   the preview shows 3 vehicles, 4 documents, 6 maintenance records and 2 new
   parts, and a warning that one part number already exists and is skipped.
4. Press **Import**. Open **Vehicles** and find the `SAMPLE-` trucks, with
   their history and their service schedule already worked out.
5. Optional: check the same file again to show it is refused ("already
   exists"), then sign in as the Owner and **Undo** the run on the Import page.

Say: the client's real spreadsheets go through the same template, into the
production project, once the data is ready.

## 2. "Drivers complete trip logs and issue reports on their phones"

As **driver3**, on the phone:

1. The home screen shows one task at a time. Press **Start trip**, choose a
   vehicle, enter the odometer and fuel, and tick the pre-trip checks.
2. Press **Log refuel** and enter the litres, and the cost if known.
3. Press **Report issue**, pick a severity, and describe it.
4. Point at the sync badge: **Saved on phone** → **Sending…** → **Synced**.
   Turn on airplane mode, log something, and show it waits in the **Outbox**
   until the signal returns.
5. Press **End trip** with the closing odometer.

Then, as the Fleet Manager, show the new issue in **Issues** and the trip in
**Trips and fuel**.

## 3. "Service and document alerts fire correctly"

As the **Fleet Manager**:

1. The bell in the header counts unacknowledged alerts. Open **Alerts** and
   filter by level: upcoming (amber), due, overdue or expired (red).
2. Open a vehicle with an overdue service: its **Services** table shows when
   each service was last done and when it is next due, by km and by date.
3. Open **Settings → Service rules** and show the rule behind it (for
   example, engine oil every 60,000 km or 12 months). Change a threshold under
   **Settings** to show the warning window is the client's to set.
4. Open **Reports → Expiry calendar** for the documents and services due in the
   next 90 days, and export it to Excel.

## 4. "Which trucks cost us the most, and why?" in under a minute

As the **Owner**:

1. Open the **Dashboard** and set the range to **Last 12 months**.
2. Read **Maintenance cost per vehicle (top 15)** and **Top problem vehicles**
   (most breakdowns, then highest repair cost).
3. Click the top vehicle. Its report shows totals, cost per km against the
   fleet average, its services and documents, and a timeline of every event.
4. For the "why": **Maintenance cost by category** and **Planned vs
   unplanned** on the dashboard, or **Reports → Maintenance** filtered to that
   vehicle and exported.

## If something goes wrong

- **Sign-in loops back to the login page:** the app's URL is missing from
  Supabase → Authentication → URL configuration.
- **"Could not load this section":** the Supabase project may be paused (free
  tier, after 7 days idle). Restore it from the Supabase dashboard.
- **The driver app shows "Not sent":** the phone is offline or signed out;
  press **Retry** once it is back online.
