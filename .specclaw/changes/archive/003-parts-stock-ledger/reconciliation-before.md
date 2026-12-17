# Reconciliation — before 0014

Captured 2026-12-14 17:08 UTC from project hrcymuxucnikrrfcmqgj with scripts/reconcile-stock.sql (read-only). Legacy adjust rows: 0.

```
┌─────────┬─────────────────┬────────────────────────────┬──────────────┬────────────┬─────────┬────────────────────┐
│ (index) │ part_no         │ name                       │ qty_in_stock │ ledger_sum │ diff    │ legacy_adjust_rows │
├─────────┼─────────────────┼────────────────────────────┼──────────────┼────────────┼─────────┼────────────────────┤
│ 0       │ 'DEMO-BRK-DISC' │ 'Brake disc'               │ '12.00'      │ '0'        │ '12.00' │ 0                  │
│ 1       │ 'DEMO-BRK-PAD'  │ 'Brake pad set (axle)'     │ '12.00'      │ '-6.00'    │ '18.00' │ 0                  │
│ 2       │ 'DEMO-CLT-10'   │ 'Coolant (10 l)'           │ '22.00'      │ '0'        │ '22.00' │ 0                  │
│ 3       │ 'DEMO-ELE-H7'   │ 'Headlight bulb H7'        │ '65.00'      │ '-15.00'   │ '80.00' │ 0                  │
│ 4       │ 'DEMO-FLT-AIR'  │ 'Air filter'               │ '22.00'      │ '-12.00'   │ '34.00' │ 0                  │
│ 5       │ 'DEMO-FLT-FUEL' │ 'Fuel filter'              │ '29.00'      │ '0'        │ '29.00' │ 0                  │
│ 6       │ 'DEMO-FLT-OIL'  │ 'Oil filter'               │ '52.00'      │ '-8.00'    │ '60.00' │ 0                  │
│ 7       │ 'DEMO-OIL-1540' │ 'Engine oil 15W-40 (20 l)' │ '45.00'      │ '-3.00'    │ '48.00' │ 0                  │
│ 8       │ 'DEMO-SUS-SHK'  │ 'Shock absorber'           │ '14.00'      │ '0'        │ '14.00' │ 0                  │
│ 9       │ 'DEMO-TRN-CLT'  │ 'Clutch kit'               │ '4.00'       │ '0'        │ '4.00'  │ 0                  │
│ 10      │ 'DEMO-TRN-OIL'  │ 'Gearbox oil (20 l)'       │ '9.00'       │ '0'        │ '9.00'  │ 0                  │
│ 11      │ 'DEMO-TYR-315'  │ 'Drive tyre 315/80 R22.5'  │ '2.00'       │ '-10.00'   │ '12.00' │ 0                  │
└─────────┴─────────────────┴────────────────────────────┴──────────────┴────────────┴─────────┴────────────────────┘
```
