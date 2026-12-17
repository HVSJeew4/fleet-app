import type { Route } from 'next';

/**
 * Where an alert is fixed (FR-10): the issue, the part, or else the vehicle.
 * Null when there is nowhere to go (an alert with no vehicle and no known source).
 */
export function alertSourceHref(a: {
  source_table: string;
  source_id: string | null;
  vehicle_id: string | null;
}): Route | null {
  if (a.source_table === 'issues' && a.source_id !== null) {
    return `/app/issues/${a.source_id}` as Route;
  }
  if (a.source_table === 'parts' && a.source_id !== null) {
    return `/app/parts/${a.source_id}` as Route;
  }
  if (a.vehicle_id !== null) return `/app/vehicles/${a.vehicle_id}` as Route;
  return null;
}

/** A timestamp in the fleet's local time (Europe/Rome), date and minutes. */
export function formatRomeDateTime(value: string | null): string {
  if (value === null) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Rome',
  });
}
