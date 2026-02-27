import { describe, expect, it } from 'vitest';
import { ROICalculator } from '../../../src/services/benchmark/roi.js';

describe('roi calculator', () => {
  it('generates non-negative estimates', () => {
    const calculator = new ROICalculator();
    const report = calculator.generate({
      runId: 'run-1',
      timestamp: new Date().toISOString(),
      duration: 100,
      configuration: {
        taskCorpus: 'default',
        categoryFilters: [],
        provider: { model: 'claude', maxTokens: 10, temperature: 0 },
        concurrency: 1,
        isolation: 'worktree',
        outputFormat: 'human',
      },
      corpusId: 'default',
      corpusVersion: '1.0.0',
      results: [],
      aggregate: {
        totalTasks: 20,
        vanillaResolveRate: 0.3,
        accreteResolveRate: 0.5,
        accreteDelta: 20,
        vanillaResolved: 6,
        accreteResolved: 10,
        inconclusiveTasks: 0,
        skippedTasks: 0,
      },
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        accreteVersion: '1.0.0',
        isolationTier: 'worktree',
      },
    }, {
      teamSize: 5,
      hourlyRate: 75,
    });

    expect(report.timeSavings.hoursPerWeekPerDev).toBeGreaterThanOrEqual(0);
    expect(report.velocityImprovement.improvementPercent).toBeGreaterThanOrEqual(0);
  });
});
