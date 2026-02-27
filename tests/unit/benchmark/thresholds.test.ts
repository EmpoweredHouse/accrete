import { describe, expect, it } from 'vitest';
import { evaluateThresholds } from '../../../src/services/benchmark/runner.js';

describe('threshold evaluation', () => {
  it('passes when aggregate meets thresholds', () => {
    const result = evaluateThresholds({
      totalTasks: 20,
      vanillaResolveRate: 0.4,
      accreteResolveRate: 0.7,
      accreteDelta: 30,
      vanillaResolved: 8,
      accreteResolved: 14,
      inconclusiveTasks: 0,
      skippedTasks: 0,
    }, 15, 60);

    expect(result.passed).toBe(true);
    expect(result.reasons).toHaveLength(0);
  });

  it('fails with reasons when thresholds are missed', () => {
    const result = evaluateThresholds({
      totalTasks: 20,
      vanillaResolveRate: 0.4,
      accreteResolveRate: 0.45,
      accreteDelta: 5,
      vanillaResolved: 8,
      accreteResolved: 9,
      inconclusiveTasks: 0,
      skippedTasks: 0,
    }, 15, 60);

    expect(result.passed).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
  });
});
