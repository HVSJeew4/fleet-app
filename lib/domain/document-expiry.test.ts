import { describe, expect, it } from 'vitest';

import {
  daysUntilExpiry,
  documentLevel,
  evaluateDocuments,
} from './document-expiry';
import { DEFAULT_THRESHOLDS } from './thresholds';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const TODAY = utc('2026-12-04');

// AC-16 enumerates the cases this block must cover.
describe('documentLevel', () => {
  it('AC-16: an expiry in the past is expired', () => {
    expect(documentLevel(utc('2026-12-03'), TODAY)).toBe('expired');
    expect(documentLevel(utc('2020-01-01'), TODAY)).toBe('expired');
  });

  it('AC-16: an expiry today is due, not yet expired', () => {
    expect(documentLevel(TODAY, TODAY)).toBe('due');
  });

  it('AC-16: an expiry inside the threshold is upcoming', () => {
    expect(documentLevel(utc('2026-12-05'), TODAY)).toBe('upcoming');
    // Exactly 30 days out, the default threshold.
    expect(documentLevel(utc('2027-01-03'), TODAY)).toBe('upcoming');
  });

  it('AC-16: an expiry beyond the threshold is ok', () => {
    // 31 days out.
    expect(documentLevel(utc('2027-01-04'), TODAY)).toBe('ok');
    expect(documentLevel(utc('2027-06-01'), TODAY)).toBe('ok');
  });

  it('AC-16: no expiry recorded is null, never ok (EC-05)', () => {
    // The distinction that matters: "checked, fine" and "nobody entered it"
    // are different facts, and only one needs a person to act.
    expect(documentLevel(null, TODAY)).toBeNull();
    expect(documentLevel(undefined, TODAY)).toBeNull();
  });

  it('honours a configured threshold', () => {
    const tight = { ...DEFAULT_THRESHOLDS, documentUpcomingDays: 7 };
    expect(documentLevel(utc('2026-12-20'), TODAY)).toBe('upcoming');
    expect(documentLevel(utc('2026-12-20'), TODAY, tight)).toBe('ok');
  });
});

describe('daysUntilExpiry', () => {
  it('counts forward and backward', () => {
    expect(daysUntilExpiry(utc('2026-12-14'), TODAY)).toBe(10);
    expect(daysUntilExpiry(utc('2026-11-24'), TODAY)).toBe(-10);
    expect(daysUntilExpiry(TODAY, TODAY)).toBe(0);
  });

  it('is null when no expiry is recorded', () => {
    expect(daysUntilExpiry(null, TODAY)).toBeNull();
  });
});

describe('evaluateDocuments', () => {
  const documents = [
    { id: 'ok', docType: 'permit', expiryDate: utc('2027-06-01') },
    { id: 'none', docType: 'other', expiryDate: null },
    { id: 'expired', docType: 'insurance', expiryDate: utc('2026-11-01') },
    { id: 'upcoming', docType: 'inspection', expiryDate: utc('2026-12-20') },
    { id: 'due', docType: 'road_tax', expiryDate: TODAY },
  ];

  it('sorts worst first', () => {
    const result = evaluateDocuments(documents, TODAY);
    expect(result.map((d) => d.id)).toEqual([
      'expired',
      'due',
      'upcoming',
      'ok',
      'none',
    ]);
  });

  it('sorts a document with no expiry last — a data gap, not an emergency', () => {
    const result = evaluateDocuments(documents, TODAY);
    expect(result.at(-1)?.id).toBe('none');
    expect(result.at(-1)?.unrecorded).toBe(true);
    expect(result.at(-1)?.level).toBeNull();
  });

  it('within a level, the soonest to expire comes first', () => {
    const result = evaluateDocuments(
      [
        { id: 'later', docType: 'permit', expiryDate: utc('2026-12-30') },
        { id: 'sooner', docType: 'inspection', expiryDate: utc('2026-12-10') },
      ],
      TODAY,
    );
    expect(result.map((d) => d.id)).toEqual(['sooner', 'later']);
  });

  it('reports days remaining alongside the level', () => {
    const result = evaluateDocuments(documents, TODAY);
    const expired = result.find((d) => d.id === 'expired');
    expect(expired?.daysRemaining).toBe(-33);
  });

  it('handles an empty list', () => {
    expect(evaluateDocuments([], TODAY)).toEqual([]);
  });
});
