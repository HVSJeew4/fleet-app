import { redirect } from 'next/navigation';

/**
 * Change 010 / T9, design D8: trips and fuel live in the Trips report (009).
 * Kept so old links and bookmarks still land somewhere useful.
 */
export default function TripsPage(): never {
  redirect('/app/reports/trips');
}
