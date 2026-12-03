# Fleet Maintenance Management System — Business Requirements Document (POC)

**Prepared by:** Business Analyst
**Product Owner:** Subhash Jeewantha
**Client:** Long-haul trucking business, Italy (fleet maintenance function)
**Version:** 0.1 — Draft for client review

> Markdown transcription of `docs/source/BRD.pdf`. The PDF remains the original.

---

## 1. Executive Summary

The client operates a fleet of approximately 50 heavy trucks carrying goods for business customers on long routes of up to 2,000–3,000 km. Vehicle maintenance is managed by a Fleet Manager who today tracks services, repairs and breakdowns in a simple Excel sheet, checked manually. There are no automated alerts, no consolidated history per vehicle and no visual reporting.

This document defines a Proof of Concept (POC) for a web-based Fleet Maintenance Management System. It will give the Fleet Manager one place to record all vehicle, maintenance, breakdown, spare-part and document data; let drivers report trip readings and issues from their phones; raise in-app alerts for upcoming services and expiring documents; and give the business owner graphical dashboards across the whole fleet.

The POC is intended to demonstrate value quickly and open the door to a later phase covering order management and driver/vehicle allocation.

## 2. Business Background

- The business receives transport requests from client companies, each with a pickup and a destination.
- For each order, an available vehicle and a driver from the driver pool are allocated.
- Trips are long and may include multiple stops (for example Milan → Bologna → Florence → Rome → Naples as an illustrative route).
- The Fleet Manager is responsible for all vehicle servicing and maintenance, including mid-trip breakdowns.
- For major failures, the Fleet Manager travels to the breakdown location with diagnostic scanning equipment and carries out the repair.
- Minor issues such as a flat tyre are usually handled by the driver.

## 3. Problem Statement

- Maintenance data lives in a basic Excel file and is not structured per vehicle.
- Due services, tyre changes and oil changes are identified only by manual checking, so they can be missed.
- Mid-trip breakdowns and driver-handled repairs are not reliably recorded.
- There is no mileage or fuel history, as vehicles have no GPS or telematics.
- Insurance, licence and inspection expiry dates are not tracked with reminders.
- The owner has no visibility of maintenance cost, reliability or fleet health.

## 4. Objectives

1. Create a single, structured record of every vehicle and its full maintenance history.
2. Capture breakdowns and repairs, including those that happen during trips, from both the Fleet Manager and drivers.
3. Collect odometer and fuel readings at the start and end of every trip to drive service alerts and fuel analysis.
4. Notify users inside the application when services, parts replacement or documents are due or overdue.
5. Provide graphical dashboards and reports at fleet level and per vehicle.
6. Track spare-parts stock and usage.
7. Deliver a working POC that the client can review, refine and use as the basis for a full system.

## 5. Scope

### 5.1 In Scope (POC)

- Vehicle register, including document details stored as text
- Maintenance and service records
- Breakdown and incident reporting, including mid-trip
- Driver trip logs (start and end readings)
- Service schedules and in-app alerts
- Document expiry alerts (insurance, road tax or licence, inspection)
- Spare-parts inventory and usage against repairs
- Dashboards and reports for the Fleet Manager and Owner
- User accounts and role-based access
- A single responsive web application, installable on phones as a Progressive Web App (PWA) for drivers

### 5.2 Out of Scope (POC)

- Order management, customer requests, and vehicle or driver allocation (candidate for Phase 2)
- GPS or telematics integration (future phase)
- Native Android or iOS apps
- Email or SMS notifications
- File or photo attachments
- Integration with accounting or diagnostic scanner software
- Multi-language interface (English only for the POC)

## 6. Stakeholders and User Roles

| Role | Who | Main device | Access |
|---|---|---|---|
| Owner | Business owner | Laptop or web | View all data, dashboards and reports; manage users |
| Fleet Manager | Client's relative | Laptop or tablet | Full create, edit and delete on all maintenance data; manage users |
| Editor | Backup staff when the Fleet Manager is away | Laptop or tablet | Create and edit vehicle and maintenance data; no user management or deletion |
| Driver | Driver pool, Italian and other nationalities | Phone (PWA) | Submit trip logs and issue reports; view own submissions and assigned vehicle info |

**BA recommendation:** each person gets an individual login instead of a shared account, so every change can be traced to a named user. This matters for cost disputes and repair history.

## 7. Functional Requirements

### 7.1 Vehicle Register (FR-VEH)

- **FR-VEH-01:** Fleet Manager and Editor can create, edit and deactivate vehicles.
- **FR-VEH-02:** Each vehicle stores registration number, make, model, year, VIN or chassis number, engine number, vehicle type, fuel type, tank capacity, purchase date and current odometer.
- **FR-VEH-03:** Each vehicle stores document details as text: insurance provider, policy number, insurance expiry, road tax or licence expiry, technical inspection expiry, and any other permit with an expiry date.
- **FR-VEH-04:** Each vehicle has a status: Active, On Trip, In Maintenance, Broken Down or Inactive.
- **FR-VEH-05:** Each vehicle has a detail page showing its full history: services, repairs, breakdowns, trip logs, fuel, parts used, costs and upcoming alerts.

### 7.2 Maintenance and Service Records (FR-MNT)

- **FR-MNT-01:** Users can log a maintenance record against a vehicle, either planned (a service) or unplanned (a repair).
- **FR-MNT-02:** Proposed fields (to be confirmed or trimmed by the client): date, odometer reading, maintenance type, category (engine, brakes, tyres, electrical, suspension, transmission, body, other), problem description, work done, diagnostic fault codes from the scanner (text), parts used with quantities, labour hours, parts cost, labour cost, total cost, performed by (in-house, driver or external garage), garage name and location, downtime (start and end), and notes.
- **FR-MNT-03:** Parts selected in a record reduce spare-parts stock automatically.
- **FR-MNT-04:** Saving a service record resets the related service schedule (see 7.5).
- **FR-MNT-05:** Records can be filtered by vehicle, date range, category, type and cost.

### 7.3 Breakdown and Issue Reporting (FR-BRK)

- **FR-BRK-01:** Drivers can report an issue from their phone at any time during a trip.
- **FR-BRK-02:** An issue captures vehicle, date and time, location (typed text, such as a town or highway), odometer, category, severity (Minor, Major, Vehicle Stopped), description, and whether the driver fixed it.
- **FR-BRK-03:** Minor issues fixed by the driver, such as a flat tyre, are logged with what was done and any cost.
- **FR-BRK-04:** Major issues and Vehicle Stopped issues appear immediately as an in-app alert for the Fleet Manager.
- **FR-BRK-05:** Each issue moves through statuses: Reported, Acknowledged, In Progress, Resolved.
- **FR-BRK-06:** The Fleet Manager can turn an issue into a maintenance record when it is fixed, so the history stays linked.

### 7.4 Driver Trip Logs (FR-TRP)

- **FR-TRP-01:** At trip start, the driver selects the vehicle and records start odometer, start fuel level, date and time, and a quick pre-trip check (tyres, lights, oil, brakes, warning lights: OK or Not OK).
- **FR-TRP-02:** During the trip, the driver can log refuels: litres added, cost, odometer and location.
- **FR-TRP-03:** At trip end, the driver records end odometer, end fuel level, date and time, and any remarks.
- **FR-TRP-04:** The system calculates distance driven, fuel used and fuel consumption (litres per 100 km) per trip.
- **FR-TRP-05:** The latest end odometer updates the vehicle's current odometer, which drives service alerts.
- **FR-TRP-06:** The system flags an odometer reading lower than the previous one, or a fuel consumption far above that vehicle's average, for the Fleet Manager to check.
- **FR-TRP-07:** Trip logs record vehicle data only. Order and customer details are out of scope for the POC.

### 7.5 Service Schedules and Alerts (FR-ALR)

- **FR-ALR-01:** The Fleet Manager defines service rules per vehicle or vehicle type, each with a kilometre interval, a time interval, or both (whichever comes first).
- **FR-ALR-02:** Default rule examples, to be confirmed by the client: engine oil and filter, air and fuel filters, brake inspection, tyre rotation or replacement, gearbox oil, coolant, and a full annual service.
- **FR-ALR-03:** The system calculates the next due point from the last service record and the current odometer.
- **FR-ALR-04:** Alert levels: Upcoming (for example within 2,000 km or 14 days), Due, and Overdue. Thresholds are configurable.
- **FR-ALR-05:** Document alerts for insurance, road tax or licence, and inspection: Upcoming (for example 30 days before), Due and Expired.
- **FR-ALR-06:** All alerts appear in the app only: a notification bell, an alerts list, and colour-coded badges on vehicles. No email or SMS in the POC.
- **FR-ALR-07:** Users can acknowledge an alert. It clears automatically when the related service is logged or the document date is updated.
- **FR-ALR-08:** Drivers see warnings for their selected vehicle, for example "Oil change overdue" when they start a trip.

### 7.6 Spare Parts Inventory (FR-PRT)

- **FR-PRT-01:** Fleet Manager and Editor maintain a parts catalogue: part name, part number, category, compatible vehicles, unit, unit cost, supplier, and quantity in stock.
- **FR-PRT-02:** Stock in: record purchases with date, quantity, cost and supplier.
- **FR-PRT-03:** Stock out: automatic when parts are used in a maintenance record, or a manual adjustment with a reason.
- **FR-PRT-04:** Each part has a minimum stock level and raises an in-app Low Stock alert below it.
- **FR-PRT-05:** Each part shows usage history: which vehicles used it, when and at what cost.

### 7.7 Dashboards and Reports (FR-RPT)

The aim is to turn data the business has never had into clear pictures. Every chart filters by date range, and by vehicle where relevant.

**Fleet dashboard (Owner and Fleet Manager):**

- Fleet status at a glance: counts of Active, On Trip, In Maintenance, Broken Down
- Open alerts by level: upcoming, due, overdue services and documents
- Total maintenance cost per month (trend line)
- Maintenance cost per vehicle (ranked bar chart)
- Cost by category: engine, tyres, brakes and so on
- Breakdowns per vehicle and per month
- Top 10 most problematic vehicles
- Fleet distance driven per month
- Fuel consumption per vehicle (litres per 100 km) against the fleet average
- Fuel cost per month
- Vehicle downtime (days off the road)
- Cost per kilometre per vehicle
- Planned vs unplanned maintenance ratio
- In-house vs driver vs external garage repairs
- Spare-parts stock value and low-stock items

**Vehicle detail report:** one page per truck with a timeline of every event, cost totals, distance, fuel trend, breakdown count, and upcoming services and documents.

**List reports:** maintenance history, breakdown log, trip log, fuel log, parts usage, and an expiry calendar. Each list can be filtered and exported to Excel or CSV.

### 7.8 Users and Access (FR-USR)

- **FR-USR-01:** Login with email or username and password.
- **FR-USR-02:** Owner and Fleet Manager can create, deactivate and reset users, and assign roles (Owner, Fleet Manager, Editor, Driver).
- **FR-USR-03:** Each record stores who created and last changed it, and when (audit trail).
- **FR-USR-04:** Drivers see only the driver screens: start trip, refuel, report issue, end trip, and their own history.

## 8. Non-Functional Requirements

| Area | Requirement |
|---|---|
| Platform | One responsive web application; desktop and tablet layouts for the Fleet Manager and Owner; mobile layout for drivers |
| Installable | Drivers install it to their phone home screen as a Progressive Web App (PWA) from Chrome or Safari |
| Offline | Driver forms can be filled with weak signal and sync when back online (important on long highway routes) |
| Usability | Driver screens use big buttons, minimal typing and dropdowns; a trip start or end takes under 1 minute |
| Language | English for the POC; designed so Italian and other languages can be added later |
| Units and currency | Kilometres, litres and euros by default; configurable |
| Security | HTTPS, hashed passwords, role-based access, audit trail |
| Data protection | Hosting and data handling suitable for GDPR, since the client operates in Italy |
| Performance | Pages load in under 3 seconds for a fleet of 50 to 200 vehicles |
| Backup | Daily automatic database backup |
| Data import | One-time import of the client's existing Excel sheet |

## 9. Key User Journeys

1. **Mid-trip breakdown:** the driver reports a Major issue → the Fleet Manager sees an alert → acknowledges it → travels with the scanner and fixes the truck → logs a maintenance record with fault codes, parts and cost → the issue closes and the vehicle returns to On Trip.
2. **Minor driver fix:** the driver reports a flat tyre as Minor and fixed by driver, with cost → it is saved to the vehicle history with no action needed.
3. **Routine service:** the end-of-trip odometer pushes a truck within 2,000 km of an oil change → an Upcoming alert appears → the Fleet Manager plans and logs the service → the alert clears and the next due point is reset.
4. **Owner review:** the Owner opens the dashboard, sees cost per vehicle and the top problem trucks, and opens a vehicle page to see why.

## 10. Assumptions

- Drivers have smartphones with internet access for most of each trip.
- Drivers can use a simple English interface.
- Vehicles have no GPS, so odometer and fuel come from driver entries.
- Document details are stored as text, with no attachments.
- The client will share the current Excel sheet for import and to validate the fields.

## 11. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Drivers skip or rush trip logs | Keep forms very short, block starting a new trip until the last one is closed, and show the manager missing logs |
| Wrong odometer entries | Validation against the last reading, plus flags for the manager |
| Poor signal on routes | Offline-capable driver forms |
| Service intervals unknown | Start with sensible defaults; the client adjusts them in settings |
| Low adoption by the Fleet Manager | Import existing Excel data so the system is useful from day one |

## 12. Phasing

1. **POC (this document):** vehicles, maintenance, breakdowns, trip logs, alerts, parts, dashboards, users.
2. **Phase 2:** order management, customer requests, vehicle and driver allocation, linking trips to orders, driver records and licence expiry.
3. **Phase 3:** GPS or telematics integration, email or push notifications, attachments and photos, multi-language, maintenance cost forecasting.

## 13. POC Success Criteria

- All 50+ vehicles and the existing Excel history are loaded.
- Drivers can complete trip logs and issue reports on their phones without training beyond a short demo.
- Service and document alerts fire correctly for test data.
- The Owner can answer "which trucks cost us the most, and why?" from the dashboard in under a minute.

## 14. Open Questions for the Client

- Share the current Excel sheet so fields and history can be validated.
- Confirm the service intervals per maintenance type (km and months).
- Confirm the alert thresholds (for example 2,000 km and 30 days).
- Which fields in the maintenance record should be removed or added?
- Do drivers keep the same truck, or change trucks between trips?
- Are trailers tracked separately from tractor units?
- Is currency euros, and are distances in kilometres?
- How many spare-part types are kept in stock today?
- Preferred POC review date and who attends.
