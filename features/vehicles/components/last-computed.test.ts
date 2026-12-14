import { describe, expect, it } from 'vitest';

import { formatDate } from '@/lib/utils';

import { lastComputedLabel } from './last-computed';

describe('lastComputedLabel', () => {
  it('says alerts are not computed yet when there is no timestamp', () => {
    expect(lastComputedLabel(null)).toBe('Alerts not computed yet');
  });

  it('gives the formatted date when alerts have been computed', () => {
    const at = '2026-12-07T10:00:00Z';
    expect(lastComputedLabel(at)).toBe(`Last computed: ${formatDate(at)}`);
  });
});
