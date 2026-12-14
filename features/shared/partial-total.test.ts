import { describe, expect, it } from 'vitest';

import { partialTotal } from './partial-total';

describe('partialTotal', () => {
  it('states the true total when the view is partial', () => {
    expect(partialTotal(8, 3)).toBe('Showing the 3 most recent of 8.');
  });

  it('is null when every row is shown', () => {
    expect(partialTotal(8, 8)).toBeNull();
  });

  it('uses the total from the query, not the page size', () => {
    expect(partialTotal(377, 20)).toContain('377');
  });
});
