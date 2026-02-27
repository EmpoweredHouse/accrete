import { describe, expect, it } from 'vitest';
import { ReportGenerator } from '../../../src/services/benchmark/reporter.js';
import { TrendAnalyzer } from '../../../src/services/benchmark/trend.js';

describe('report + trend integration', () => {
  it('formats markdown report with trend section', () => {
    const reporter = new ReportGenerator();
    const markdown = reporter.formatROIReportMarkdown({
      runId: 'run-1',
      generatedAt: new Date().toISOString(),
      resolveRateImprovement: 20,
      timeSavings: {
        hoursPerWeekPerDev: 2,
        annualHoursPerTeam: 400,
        assumptions: ['a'],
      },
      reworkReduction: {
        reductionPercent: 10,
        category: 'test',
        assumptions: ['a'],
      },
      velocityImprovement: {
        improvementPercent: 12,
        contextSwitchReduction: 'flow-break to attention-break threshold crossed',
        assumptions: ['a'],
      },
      trend: {
        direction: 'improving',
        slope: 1.1,
        dataPoints: 3,
        anomalies: [],
        ewma: 19,
      },
    }, {
      runId: 'run-1',
      timestamp: new Date().toISOString(),
      duration: 100,
      configuration: {
        taskCorpus: 'default',
        categoryFilters: [],
        provider: { model: 'claude', maxTokens: 100, temperature: 0 },
        concurrency: 1,
        isolation: 'worktree',
        outputFormat: 'human',
      },
      corpusId: 'default',
      corpusVersion: '1',
      results: [],
      aggregate: {
        totalTasks: 20,
        vanillaResolveRate: 0.4,
        accreteResolveRate: 0.6,
        accreteDelta: 20,
        vanillaResolved: 8,
        accreteResolved: 12,
        inconclusiveTasks: 0,
        skippedTasks: 0,
      },
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        accreteVersion: '1',
        isolationTier: 'worktree',
      },
    });

    expect(markdown).toContain('## Trend (3 runs)');
  });

  it('analyzes trend over multiple runs', () => {
    const analyzer = new TrendAnalyzer();
    const trend = analyzer.analyze([
      { runId: 'a', timestamp: '2026-01-01T00:00:00.000Z', aggregate: { accreteDelta: 5 } },
      { runId: 'b', timestamp: '2026-01-02T00:00:00.000Z', aggregate: { accreteDelta: 10 } },
    ] as any);

    expect(trend.trend.dataPoints).toBe(2);
  });
});
