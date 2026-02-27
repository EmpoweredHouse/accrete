import type {
  BenchmarkProgressEvent,
  BenchmarkRun,
  ROIReport,
  RunThresholdResult,
} from '../../models/benchmark.js';

function percentage(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export class ReportGenerator {
  private countStatuses(statuses: string[]): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const status of statuses) {
      counts[status] = (counts[status] ?? 0) + 1;
    }
    return counts;
  }

  private formatEta(etaMs?: number): string {
    if (typeof etaMs !== 'number' || etaMs <= 0) {
      return '';
    }

    const seconds = Math.ceil(etaMs / 1000);
    return ` (eta ~${seconds}s)`;
  }

  formatRunSummary(run: BenchmarkRun, threshold?: RunThresholdResult, baselineOnly: boolean = false): string {
    const vanillaStatusCounts = this.countStatuses(run.results.map(result => result.vanilla.status));
    const accreteStatusCounts = this.countStatuses(run.results.map(result => result.accrete.status));
    const evaluableComparisons = run.results.filter(result =>
      !['error', 'inconclusive', 'skipped'].includes(result.vanilla.status) &&
      !['error', 'inconclusive', 'skipped'].includes(result.accrete.status),
    ).length;

    const lines = [
      `Benchmark Run: ${run.runId}`,
      `  Corpus: ${run.corpusId} (${run.aggregate.totalTasks} tasks)`,
      `  Provider: ${run.configuration.provider.model}`,
      `  Isolation: ${run.configuration.isolation}`,
      '',
      'Results:',
      `  Vanilla Resolve Rate:    ${percentage(run.aggregate.vanillaResolveRate)} (${run.aggregate.vanillaResolved}/${run.aggregate.totalTasks})`,
      `  Accrete Resolve Rate:    ${percentage(run.aggregate.accreteResolveRate)} (${run.aggregate.accreteResolved}/${run.aggregate.totalTasks})`,
      `  Accrete Delta:          ${run.aggregate.accreteDelta >= 0 ? '+' : ''}${run.aggregate.accreteDelta.toFixed(1)} percentage points`,
      `  Evaluable Comparisons:  ${evaluableComparisons}/${run.aggregate.totalTasks}`,
      `  Vanilla Non-Evaluable:  error=${vanillaStatusCounts.error ?? 0}, inconclusive=${vanillaStatusCounts.inconclusive ?? 0}, skipped=${vanillaStatusCounts.skipped ?? 0}`,
      `  Accrete Non-Evaluable:  error=${accreteStatusCounts.error ?? 0}, inconclusive=${accreteStatusCounts.inconclusive ?? 0}, skipped=${accreteStatusCounts.skipped ?? 0}`,
    ];

    if (baselineOnly) {
      lines.push('');
      lines.push('No decision records matched tasks. Baseline-only context was used for Accrete runs.');
    }

    if (threshold) {
      lines.push('');
      lines.push(`Thresholds: ${threshold.passed ? 'PASS' : 'FAIL'}`);
      for (const reason of threshold.reasons) {
        lines.push(`  - ${reason}`);
      }
    }

    return lines.join('\n');
  }

  formatTaskBreakdown(run: BenchmarkRun): string {
    const maxTitle = Math.max(4, ...run.results.map(r => r.taskTitle.length));
    const titleWidth = Math.min(maxTitle, 50);
    const header = 'Task'.padEnd(titleWidth);

    const lines = [
      '',
      'Per-Task Breakdown:',
      `  ${header} Category     Vanilla      Accrete`,
    ];

    for (const item of run.results) {
      const task = item.taskTitle.length > titleWidth
        ? item.taskTitle.slice(0, titleWidth - 1) + '\u2026'
        : item.taskTitle.padEnd(titleWidth);
      const category = item.category.padEnd(12).slice(0, 12);
      lines.push(
        `  ${task} ${category} ${item.vanilla.status.toUpperCase().padEnd(12)} ${item.accrete.status.toUpperCase()}`,
      );
    }

    return lines.join('\n');
  }

  formatProgressEvent(event: BenchmarkProgressEvent, asJson: boolean): string {
    if (asJson) {
      return JSON.stringify(event);
    }

    if (event.event === 'task_start') {
      return `[${event.progress?.current ?? 0}/${event.progress?.total ?? 0}] Running ${event.taskId} [${event.condition}]...${this.formatEta(event.progress?.etaMs)}`;
    }

    if (event.event === 'task_complete') {
      return `[${event.progress?.current ?? 0}/${event.progress?.total ?? 0}] ${event.taskId} [${event.condition}] => ${event.status?.toUpperCase()}${this.formatEta(event.progress?.etaMs)}`;
    }

    return `Run complete: ${event.runId}`;
  }

  formatRunJson(run: BenchmarkRun, threshold?: RunThresholdResult): string {
    return JSON.stringify({
      ...run,
      thresholds: threshold,
    }, null, 2);
  }

  formatROIReportMarkdown(report: ROIReport, run: BenchmarkRun): string {
    const lines = [
      `# ROI Report: Benchmark Run ${report.runId}`,
      '',
      '## Resolve Rate Impact',
      `- Vanilla: ${(run.aggregate.vanillaResolveRate * 100).toFixed(1)}%`,
      `- Accrete: ${(run.aggregate.accreteResolveRate * 100).toFixed(1)}%`,
      `- Delta: ${report.resolveRateImprovement >= 0 ? '+' : ''}${report.resolveRateImprovement.toFixed(1)}pp`,
      '',
      '## Time Savings',
      `- Estimated ${report.timeSavings.hoursPerWeekPerDev.toFixed(2)} hours saved per developer per week`,
      `- Projected ${report.timeSavings.annualHoursPerTeam.toFixed(1)} hours annually for team`,
      '- Assumptions:',
      ...report.timeSavings.assumptions.map(value => `  - ${value}`),
      '',
      '## Rework Reduction',
      `- Estimated ${report.reworkReduction.reductionPercent.toFixed(1)}% reduction in rework cycles`,
      `- Category: ${report.reworkReduction.category}`,
      '- Assumptions:',
      ...report.reworkReduction.assumptions.map(value => `  - ${value}`),
      '',
      '## Velocity Improvement',
      `- Estimated ${report.velocityImprovement.improvementPercent.toFixed(1)}% velocity improvement`,
      `- Context-switch reduction: ${report.velocityImprovement.contextSwitchReduction}`,
      '- Assumptions:',
      ...report.velocityImprovement.assumptions.map(value => `  - ${value}`),
    ];

    if (report.trend) {
      lines.push('');
      lines.push(`## Trend (${report.trend.dataPoints} runs)`);
      lines.push(`- Direction: ${report.trend.direction}`);
      lines.push(`- Slope: ${report.trend.slope.toFixed(2)}`);
      lines.push(`- EWMA delta: ${report.trend.ewma.toFixed(2)}pp`);
      if (report.trend.anomalies.length > 0) {
        lines.push('- Anomalies:');
        for (const anomaly of report.trend.anomalies) {
          lines.push(`  - ${anomaly.runId}: ${anomaly.metric} (${anomaly.zScore.toFixed(2)})`);
        }
      }
    }

    return lines.join('\n') + '\n';
  }
}
