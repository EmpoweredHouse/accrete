import { describe, expect, it } from 'vitest';
import { ewma, welchTTest, zScore } from '../../../src/lib/stats.js';

describe('stats library', () => {
  it('computes ewma', () => {
    const value = ewma([10, 20, 30], 0.5);
    expect(value).toBeGreaterThan(10);
    expect(value).toBeLessThan(30);
  });

  it('computes z-score', () => {
    const score = zScore(4, [1, 2, 3, 4, 5]);
    expect(Number.isFinite(score)).toBe(true);
  });

  it('computes welch t-test value', () => {
    const t = welchTTest([1, 2, 3], [2, 3, 4]);
    expect(Number.isFinite(t)).toBe(true);
  });
});
