import { describe, expect, it } from 'vitest';

import {
  alertBadge,
  issueSeverityBadge,
  issueStatusBadge,
  stockBadge,
  stockStatus,
  vehicleBadge,
} from './status-badge';
import { strings } from '@/lib/strings';
import type { AlertLevel, VehicleStatus } from '@/lib/db';

/**
 * Decision D4 and spec AC-10.
 *
 * AC-10 says an unevaluated vehicle reads grey and says so, rather than
 * reading green. That criterion cannot be demonstrated against the live
 * project: `select count(*) from v_vehicle_summary where worst_alert_level is
 * null` returns 0 -- the seed gives all 50 vehicles an open alert, so the
 * branch is unreachable from the browser. It is reachable here.
 *
 * The failure this guards against is silent. A null level rendered green is a
 * screen that says "this truck is fine" about a truck nobody has checked, and
 * it looks exactly like a correct screen.
 */

const EVERY_LEVEL: AlertLevel[] = ['ok', 'upcoming', 'due', 'overdue', 'expired'];

describe('alertBadge', () => {
  it('renders a vehicle nothing has evaluated as grey, not green (AC-10)', () => {
    const badge = alertBadge(null);

    expect(badge.tone).toBe('inactive');
    expect(badge.tone).not.toBe('ok');
    expect(badge.label).toBe(strings.vehicles.detail.notEvaluated);
  });

  it('renders a document with no expiry as unrecorded, not ok (AC-14, EC-05)', () => {
    // The exact label document-list.tsx passes. Taken from strings rather than
    // written out, so the assertion follows the wording instead of pinning a
    // copy of it that can drift out of step with the screen.
    const badge = alertBadge(null, strings.documents.noExpiry);

    expect(badge.tone).toBe('inactive');
    expect(badge.tone).not.toBe('ok');
    expect(badge.label).toBe(strings.documents.noExpiry);
    expect(badge.label).not.toBe(strings.alertLevel.ok);
  });

  it('never gives a real level the unevaluated tone', () => {
    for (const level of EVERY_LEVEL) {
      expect(alertBadge(level).tone).not.toBe('inactive');
    }
  });

  it('maps each level to the colour CLAUDE.md names', () => {
    // "green ok, amber upcoming/due, red overdue/broken".
    expect(alertBadge('ok').tone).toBe('ok');
    expect(alertBadge('upcoming').tone).toBe('upcoming');
    expect(alertBadge('due').tone).toBe('due');
    expect(alertBadge('overdue').tone).toBe('overdue');
    // 'expired' is a certificate that ran out; 'overdue' is a service that was
    // missed. Different words, same degree of wrong, same red.
    expect(alertBadge('expired').tone).toBe('overdue');
  });

  it('gives every level words of its own', () => {
    const labels = EVERY_LEVEL.map((l) => alertBadge(l).label);
    expect(new Set(labels).size).toBe(EVERY_LEVEL.length);
    expect(labels.every((l) => l.length > 0)).toBe(true);
  });
});

describe('vehicleBadge', () => {
  it('colours a broken-down truck red and a retired one grey', () => {
    expect(vehicleBadge('broken_down').tone).toBe('overdue');
    expect(vehicleBadge('inactive').tone).toBe('inactive');
    expect(vehicleBadge('active').tone).toBe('ok');
  });

  it('has a tone and words for every status the database can hold', () => {
    const EVERY_STATUS: VehicleStatus[] = [
      'active',
      'on_trip',
      'in_maintenance',
      'broken_down',
      'inactive',
    ];

    for (const status of EVERY_STATUS) {
      const badge = vehicleBadge(status);
      expect(badge.tone).toBeTruthy();
      expect(badge.label.length).toBeGreaterThan(0);
    }
  });
});

describe('stockBadge (003 NFR-3)', () => {
  it('is red at or below zero, even when the minimum is zero', () => {
    expect(stockStatus(0, 0)).toBe('out');
    expect(stockStatus(-1, 5)).toBe('out');
    expect(stockBadge(0, 0).tone).toBe('overdue');
  });

  it('is amber below the minimum', () => {
    expect(stockStatus(2, 5)).toBe('low');
    expect(stockBadge(2, 5)).toEqual({ tone: 'upcoming', label: strings.parts.status.low });
  });

  it('is green at or above the minimum', () => {
    expect(stockStatus(5, 5)).toBe('ok');
    expect(stockBadge(8, 5).tone).toBe('ok');
  });
});

describe('issue badges (006)', () => {
  it('reads minor green, major amber and a stopped vehicle red', () => {
    expect(issueSeverityBadge('minor').tone).toBe('ok');
    expect(issueSeverityBadge('major').tone).toBe('due');
    expect(issueSeverityBadge('vehicle_stopped').tone).toBe('overdue');
    expect(issueSeverityBadge('vehicle_stopped').label).toBe(
      strings.issues.severities.vehicle_stopped
    );
  });

  it('reads a resolved issue green and an unresolved one never green', () => {
    expect(issueStatusBadge('resolved').tone).toBe('ok');
    for (const s of ['reported', 'acknowledged', 'in_progress'] as const) {
      expect(issueStatusBadge(s).tone).not.toBe('ok');
    }
  });
});
