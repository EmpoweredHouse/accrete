import { describe, expect, it } from 'vitest';
import { TrendAnalyzer } from '../../../src/services/benchmark/trend.js';

describe('trend analyzer', () => {
  it('returns stable defaults for empty input', () => {
    const trend = new TrendAnalyzer().analyze([]);
    expect(trend.trend.dataPoints).toBe(0);
    expect(trend.trend.direction).toBe('stable');
  });

  it('detects trend direction for rising deltas', () => {
    const now = Date.now();
    const runs = [5, 12, 20].map((delta, idx) => ({
      runId: `run-${idx}`,
      timestamp: new Date(now + idx * 1000).toISOString(),
      duration: 10,
      configuration: {
        taskCorpus: 'default',
        categoryFilters: [],
        provider: { model: 'claude', maxTokens: 10, temperature: 0 },
        concurrency: 1,
        isolation: 'worktree' as const,
        outputFormat: 'human' as const,
      },
      corpusId: 'default',
      corpusVersion: '1',
      results: [],
      aggregate: {
        totalTasks: 20,
        vanillaResolveRate: 0.2,
        accreteResolveRate: 0.2 + (delta / 100),
        accreteDelta: delta,
        vanillaResolved: 0,
        accreteResolved: 0,
        inconclusiveTasks: 0,
        skippedTasks: 0,
      },
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        accreteVersion: '1',
        isolationTier: 'worktree',
      },
    }));

    const analyzed = new TrendAnalyzer().analyze(runs);
    expect(analyzed.trend.direction).toBe('improving');
  });
});
