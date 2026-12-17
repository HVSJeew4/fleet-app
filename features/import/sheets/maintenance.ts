import {
  MAINTENANCE_CATEGORIES,
  PERFORMED_BY,
  RECORD_TYPES,
} from '@/features/maintenance/schema';
import { strings } from '@/lib/strings';

import { listValues, type SheetDef } from '../types';

const h = strings.import.columns.maintenance;

export const maintenanceSheet: SheetDef = {
  key: 'maintenance',
  name: strings.import.sheets.maintenance,
  columns: [
    {
      key: 'registration_no',
      header: h.registration_no,
      required: true,
      kind: 'text',
      max: 32,
      help: strings.import.help.registration_no_history,
    },
    { key: 'date', header: h.date, required: true, kind: 'date' },
    {
      key: 'odometer_km',
      header: h.odometer_km,
      required: true,
      kind: 'int',
      min: 0,
      maxValue: 10_000_000,
    },
    {
      key: 'record_type',
      header: h.record_type,
      required: true,
      kind: 'list',
      values: listValues(RECORD_TYPES, strings.maintenance.recordTypes),
    },
    {
      key: 'category',
      header: h.category,
      required: true,
      kind: 'list',
      values: listValues(MAINTENANCE_CATEGORIES, strings.parts.categories),
    },
    {
      key: 'service_type',
      header: h.service_type,
      required: false,
      kind: 'service_type',
      max: 120,
      help: strings.import.help.service_type,
    },
    { key: 'problem', header: h.problem, required: false, kind: 'text', max: 2000 },
    { key: 'work_done', header: h.work_done, required: false, kind: 'text', max: 2000 },
    {
      key: 'fault_codes',
      header: h.fault_codes,
      required: false,
      kind: 'text',
      max: 500,
    },
    {
      key: 'performed_by',
      header: h.performed_by,
      required: true,
      kind: 'list',
      values: listValues(PERFORMED_BY, strings.maintenance.performedBy),
    },
    {
      key: 'garage_name',
      header: h.garage_name,
      required: false,
      kind: 'text',
      max: 200,
    },
    {
      key: 'garage_location',
      header: h.garage_location,
      required: false,
      kind: 'text',
      max: 200,
    },
    {
      key: 'labour_hours',
      header: h.labour_hours,
      required: false,
      kind: 'number',
      min: 0,
      maxValue: 10000,
    },
    {
      key: 'labour_cost',
      header: h.labour_cost,
      required: false,
      kind: 'number',
      min: 0,
      maxValue: 10_000_000,
    },
    {
      key: 'parts_cost',
      header: h.parts_cost,
      required: false,
      kind: 'number',
      min: 0,
      maxValue: 10_000_000,
    },
    { key: 'downtime_start', header: h.downtime_start, required: false, kind: 'date' },
    { key: 'downtime_end', header: h.downtime_end, required: false, kind: 'date' },
    { key: 'notes', header: h.notes, required: false, kind: 'text', max: 2000 },
  ],
};
