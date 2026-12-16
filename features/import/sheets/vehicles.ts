import { strings } from '@/lib/strings';

import type { SheetDef } from '../types';

const h = strings.import.columns.vehicles;

/**
 * Status is left out on purpose: the vehicle form does not edit it either, and
 * a new vehicle starts active.
 */
export const vehiclesSheet: SheetDef = {
  key: 'vehicles',
  name: strings.import.sheets.vehicles,
  columns: [
    {
      key: 'registration_no',
      header: h.registration_no,
      required: true,
      kind: 'text',
      max: 32,
    },
    { key: 'make', header: h.make, required: true, kind: 'text', max: 64 },
    { key: 'model', header: h.model, required: true, kind: 'text', max: 64 },
    {
      key: 'vehicle_type',
      header: h.vehicle_type,
      required: true,
      kind: 'text',
      max: 32,
      help: strings.import.help.vehicle_type,
    },
    { key: 'fuel_type', header: h.fuel_type, required: true, kind: 'text', max: 32 },
    {
      key: 'year',
      header: h.year,
      required: false,
      kind: 'int',
      min: 1950,
      maxValue: 2100,
    },
    { key: 'vin', header: h.vin, required: false, kind: 'text', max: 32 },
    { key: 'engine_no', header: h.engine_no, required: false, kind: 'text', max: 64 },
    {
      key: 'tank_capacity_l',
      header: h.tank_capacity_l,
      required: false,
      kind: 'number',
      min: 0.01,
      maxValue: 10000,
    },
    { key: 'purchase_date', header: h.purchase_date, required: false, kind: 'date' },
    {
      key: 'current_odometer_km',
      header: h.current_odometer_km,
      required: true,
      kind: 'int',
      min: 0,
      maxValue: 10_000_000,
    },
    { key: 'notes', header: h.notes, required: false, kind: 'text', max: 2000 },
  ],
};
