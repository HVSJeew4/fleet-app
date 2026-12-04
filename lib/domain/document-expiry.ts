/**
 * Document expiry levels.
 *
 * Change 001-foundation-auth-shell / T12. Spec FR-44.
 *
 * BRD FR-ALR-05: "Document alerts for insurance, road tax or licence, and
 * inspection: Upcoming (for example 30 days before), Due and Expired."
 *
 * Mirrors `fn_document_level` (supabase/migrations/0004_functions.sql).
 *
 * Documents say `expired` where a service says `overdue` — the client's words,
 * and the two rank the same (see `alertLevelRank`).
 */

import {
  DEFAULT_THRESHOLDS,
  type AlertLevel,
  type Thresholds,
} from './thresholds';
import { daysBetween } from './service-due';

/**
 * A document's level, or `null` when no expiry is recorded.
 *
 * Spec EC-05: a document with no expiry date never alerts, and is **not** `ok`.
 * "We checked and it is fine" and "nobody has entered this yet" are different
 * facts, and only one of them needs a person to do something. Collapsing them
 * into `ok` is how an un-entered insurance date becomes a green badge.
 */
export type DocumentLevel = AlertLevel | null;

export function documentLevel(
  expiryDate: Date | null | undefined,
  today: Date,
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): DocumentLevel {
  if (expiryDate === null || expiryDate === undefined) return null;

  const remaining = daysBetween(today, expiryDate);

  if (remaining < 0) return 'expired';
  if (remaining === 0) return 'due';
  if (remaining <= thresholds.documentUpcomingDays) return 'upcoming';
  return 'ok';
}

/** Days until expiry; negative once past. Null when no expiry is recorded. */
export function daysUntilExpiry(
  expiryDate: Date | null | undefined,
  today: Date,
): number | null {
  if (expiryDate === null || expiryDate === undefined) return null;
  return daysBetween(today, expiryDate);
}

export interface VehicleDocument {
  id: string;
  docType: string;
  expiryDate: Date | null;
}

export interface DocumentStatus extends VehicleDocument {
  level: DocumentLevel;
  daysRemaining: number | null;
  /** True when no expiry is recorded — surfaced as "no expiry recorded". */
  unrecorded: boolean;
}

/**
 * Evaluate a vehicle's documents, worst first.
 *
 * Documents with no expiry sort last: they are a data-entry gap, not an
 * emergency, and should not push a genuinely expired insurance down the list.
 */
export function evaluateDocuments(
  documents: readonly VehicleDocument[],
  today: Date,
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): DocumentStatus[] {
  const rank: Record<Exclude<AlertLevel, never>, number> = {
    expired: 0,
    overdue: 0,
    due: 1,
    upcoming: 2,
    ok: 3,
  };

  return documents
    .map((doc) => {
      const level = documentLevel(doc.expiryDate, today, thresholds);
      return {
        ...doc,
        level,
        daysRemaining: daysUntilExpiry(doc.expiryDate, today),
        unrecorded: level === null,
      };
    })
    .sort((a, b) => {
      const aRank = a.level === null ? 4 : rank[a.level];
      const bRank = b.level === null ? 4 : rank[b.level];
      if (aRank !== bRank) return aRank - bRank;
      // Within a level, the soonest to expire first.
      return (a.daysRemaining ?? Infinity) - (b.daysRemaining ?? Infinity);
    });
}
