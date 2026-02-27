import type { BenchmarkRun, ROIReport, TrendData } from '../../models/benchmark.js';

export interface ROIOptions {
  teamSize: number;
  hourlyRate: number;
  tasksPerWeekPerDev?: number;
  avgFixMinutes?: number;
  trend?: TrendData;
}

export class ROICalculator {
  generate(run: BenchmarkRun, options: ROIOptions): ROIReport {
    const resolveRateImprovement = run.aggregate.accreteDelta;
    const tasksPerWeek = options.tasksPerWeekPerDev ?? 20;
    const avgFixMinutes = options.avgFixMinutes ?? 30;

    const expectedResolvedPerDev = tasksPerWeek * (resolveRateImprovement / 100);
    const savedMinutesPerDev = Math.max(0, expectedResolvedPerDev * avgFixMinutes);
    const hoursPerWeekPerDev = savedMinutesPerDev / 60;
    const annualHoursPerTeam = hoursPerWeekPerDev * options.teamSize * 52;

    const reworkReduction = Math.max(0, Math.min(100, resolveRateImprovement * 0.8));
    const velocityImprovement = Math.max(0, resolveRateImprovement * 0.6);

    const contextSwitchReduction = resolveRateImprovement >= 15
      ? 'flow-break to attention-break threshold crossed'
      : 'attention-break reduction only';

    return {
      runId: run.runId,
      generatedAt: new Date().toISOString(),
      resolveRateImprovement,
      timeSavings: {
        hoursPerWeekPerDev,
        annualHoursPerTeam,
        assumptions: [
          `Tasks per developer per week: ${tasksPerWeek}`,
          `Average fix cycle duration: ${avgFixMinutes} minutes`,
          `Hourly rate: ${options.hourlyRate}`,
        ],
      },
      reworkReduction: {
        reductionPercent: reworkReduction,
        category: 'test re-runs and iterative patch attempts',
        assumptions: [
          'Rework reduction scales with resolve-rate improvement.',
          'No model retraining effects are included in this estimate.',
        ],
      },
      velocityImprovement: {
        improvementPercent: velocityImprovement,
        contextSwitchReduction,
        assumptions: [
          'Velocity impact uses a conservative 0.6x factor of resolve-rate delta.',
          'Parallelization gains are excluded from this estimate.',
        ],
      },
      trend: options.trend,
    };
  }
}
