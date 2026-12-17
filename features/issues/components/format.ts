/**
 * An issue timestamp as date and time, in the fleet's own time zone.
 *
 * Change 006-issue-reporting / T6. The fleet and its staff are in Italy, so
 * the console reads Rome time whatever the server's zone is.
 */
export function formatIssueTime(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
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
