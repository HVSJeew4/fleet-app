import type {
  AlertLevel,
  DriverHistoryRow,
  IssueSeverity,
  IssueStatus,
  Json,
  PartCategory,
  TripOptionRow,
} from '@/lib/db';

/**
 * The driver snapshot: everything the /driver client app needs to draw its
 * screens without the network.
 *
 * Change 005-driver-trips-offline / T4. Spec FR-18. Design D8.
 *
 * Kept apart from driver-queries.ts (server-only) so client code, the outbox
 * and Dexie can import the shape.
 */

export interface DriverWarning {
  level: AlertLevel;
  title: string;
}

export interface DriverOpenTrip {
  id: string;
  vehicle_id: string;
  registration_no: string;
  start_at: string;
  start_odometer_km: number;
}

/** One of the driver's own issues, for My issues (change 006, FR-8, D6). */
export interface DriverIssue {
  id: string;
  reported_at: string;
  severity: IssueSeverity;
  status: IssueStatus;
  category: PartCategory;
  description: string;
}

export interface DriverSnapshot {
  /**
   * Whose snapshot this is. Outbox items are tagged with it, so a shared phone
   * never replays one driver's queue under another driver's session.
   */
  driverId: string;
  openTrip: DriverOpenTrip | null;
  openTripWarnings: DriverWarning[];
  options: TripOptionRow[];
  history: DriverHistoryRow[];
  /** The driver's 20 latest own issues, newest first (change 006, FR-8). */
  issues: DriverIssue[];
}

/** Levels a driver is warned about (FR-ALR-08). `ok` is never shown. */
export const DRIVER_WARNING_LEVELS = ['upcoming', 'due', 'overdue', 'expired'] as const satisfies readonly AlertLevel[];

function isWarningLevel(v: unknown): v is DriverWarning['level'] {
  return typeof v === 'string' && (DRIVER_WARNING_LEVELS as readonly string[]).includes(v);
}

/**
 * The `warnings` jsonb of an fn_driver_trip_options row as typed values.
 * Entries that do not have the expected shape are dropped, never thrown.
 */
export function optionWarnings(warnings: Json): DriverWarning[] {
  if (!Array.isArray(warnings)) return [];
  const out: DriverWarning[] = [];
  for (const w of warnings) {
    if (w === null || typeof w !== 'object' || Array.isArray(w)) continue;
    const { level, title } = w;
    if (isWarningLevel(level) && typeof title === 'string') out.push({ level, title });
  }
  return out;
}
