import type { AnomalyFlag, BenchmarkRun, TrendData } from '../../models/benchmark.js';
import { ewma, linearSlope, mean, standardDeviation, zScore } from '../../lib/stats.js';

export interface TrendSummary {
  trend: TrendData;
  deltas: number[];
}

function toDirection(slope: number): TrendData['direction'] {
  if (slope > 0.5) {
    return 'improving';
  }
  if (slope < -0.5) {
    return 'regressing';
  }
  return 'stable';
}

export class TrendAnalyzer {
  analyze(runs: BenchmarkRun[]): TrendSummary {
    const sorted = [...runs].sort((left, right) => left.timestamp.localeCompare(right.timestamp));
    const deltas = sorted.map(run => run.aggregate.accreteDelta);

    if (deltas.length === 0) {
      return {
        deltas,
        trend: {
          direction: 'stable',
          slope: 0,
          dataPoints: 0,
          anomalies: [],
          ewma: 0,
        },
      };
    }

    const std = standardDeviation(deltas);
    const anomalies: AnomalyFlag[] = [];

    for (let index = 0; index < sorted.length; index += 1) {
      const run = sorted[index];
      const delta = run.aggregate.accreteDelta;
      const score = std === 0 ? 0 : zScore(delta, deltas);
      if (Math.abs(score) <= 2) {
        continue;
      }

      anomalies.push({
        runId: run.runId,
        metric: 'accreteDelta',
        zScore: score,
        direction: score > 0 ? 'high' : 'low',
      });
    }

    return {
      deltas,
      trend: {
        direction: toDirection(linearSlope(deltas)),
        slope: linearSlope(deltas),
        dataPoints: deltas.length,
        anomalies,
        ewma: ewma(deltas),
      },
    };
  }

  isHighVariance(runs: BenchmarkRun[]): boolean {
    if (runs.length < 3) {
      return false;
    }

    const deltas = runs.map(run => run.aggregate.accreteDelta);
    const avg = mean(deltas);
    if (avg === 0) {
      return false;
    }

    const std = standardDeviation(deltas);
    const variationPercent = (std / Math.abs(avg)) * 100;
    return variationPercent > 20;
  }
}
