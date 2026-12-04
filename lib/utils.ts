import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** shadcn/ui's class merger. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * A date column, as a person reads it.
 *
 * Change 002-vehicles-documents-detail / T12. Postgres `date` columns arrive
 * as 'YYYY-MM-DD' and timestamps as ISO strings; both render here. en-GB
 * because the console is English for the POC (BRD 8) and day-month order is
 * what the client's Italian staff expect — the opposite order would be read
 * wrongly for the first twelve days of every month.
 */
export function formatDate(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';

  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
