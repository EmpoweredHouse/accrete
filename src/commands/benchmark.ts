import { config as loadEnv } from 'dotenv';
import type { Command } from 'commander';
import {
  CorpusLoader,
  BenchmarkRunner,
  ReportGenerator,
  ResultStorage,
  ROICalculator,
  TrendAnalyzer,
  findMissingApiKeyEnv,
  resolveApiKeyEnvForModel,
  resolveBenchmarkProviderModel,
  resolveBenchmarkRunExitCode,
} from '../services/benchmark/index.js';
import type { OutputFormat, TaskCategory } from '../models/benchmark.js';
import { TaskCategorySchema } from '../models/benchmark.js';
import { logError, logInfo } from '../utils/errors.js';

interface RunCommandOptions {
  corpus?: string;
  category?: string;
  provider?: string;
  concurrency?: string;
  isolation?: 'worktree' | 'docker';
  output?: OutputFormat;
  thresholdDelta?: string;
  thresholdRate?: string;
}

interface ReportCommandOptions {
  run?: string;
  format?: 'markdown' | 'json';
  teamSize?: string;
  hourlyRate?: string;
}

interface TrendCommandOptions {
  runs?: string;
  format?: OutputFormat;
}

interface ListCommandOptions {
  corpus?: string;
  category?: string;
}

function parseCategories(categoryArg?: string): TaskCategory[] {
  if (!categoryArg) {
    return [];
  }

  const categories = categoryArg
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);

  const parsed = categories.map(value => TaskCategorySchema.safeParse(value));
  const invalid = parsed.filter(result => !result.success).length;
  if (invalid > 0) {
    throw new Error(`Invalid category filter: ${categoryArg}`);
  }

  return parsed.map(result => result.success ? result.data : 'bug-fix');
}

export function registerBenchmarkCommand(program: Command): void {
  const benchmarkCommand = program
    .command('benchmark')
    .description('Run benchmark comparisons with and without Accrete context');

  benchmarkCommand
    .command('run')
    .description('Run benchmark with vanilla and Accrete-enhanced conditions')
    .option('--corpus <path>', 'Path to task corpus or default', 'default')
    .option('--category <types>', 'Comma-separated categories: bug-fix,feature,refactoring,onboarding')
    .option('--provider <model>', 'Model identifier')
    .option('--concurrency <n>', 'Maximum concurrent tasks', '1')
    .option('--isolation <tier>', 'Isolation tier (worktree|docker)', 'worktree')
    .option('--output <format>', 'Output format (human|json)', 'human')
    .option('--threshold-delta <n>', 'Minimum Accrete delta percentage points')
    .option('--threshold-rate <n>', 'Minimum Accrete resolve rate percentage')
    .action(async (options: RunCommandOptions) => {
      loadEnv();
      try {
        const categories = parseCategories(options.category);
        const output = options.output ?? 'human';
        const reporter = new ReportGenerator();
        const runner = new BenchmarkRunner(process.cwd());
        const providerModel = resolveBenchmarkProviderModel(options.provider);
        const apiKeyEnv = resolveApiKeyEnvForModel(providerModel);
        const missingApiKeyEnv = findMissingApiKeyEnv(providerModel, apiKeyEnv);

        if (missingApiKeyEnv) {
          throw new Error(`Missing API key env var: ${missingApiKeyEnv}`);
        }

        const runResult = await runner.run({
          corpus: options.corpus,
          categories,
          provider: {
            model: providerModel,
            apiKeyEnv,
            maxTokens: 4096,
            temperature: 0,
          },
          concurrency: Number(options.concurrency ?? '1'),
          isolation: options.isolation,
          output,
          thresholds: {
            minAccreteDelta: options.thresholdDelta ? Number(options.thresholdDelta) : undefined,
            minResolveRate: options.thresholdRate ? Number(options.thresholdRate) : undefined,
          },
          onProgress: event => {
            const rendered = reporter.formatProgressEvent(event, output === 'json');
            if (output === 'json') {
              console.log(rendered);
            } else {
              console.error(rendered);
            }
          },
        });

        if (output === 'json') {
          console.log(reporter.formatRunJson(runResult.run, runResult.thresholdResult));
        } else {
          console.log(reporter.formatRunSummary(runResult.run, runResult.thresholdResult, runResult.baselineOnly));
          console.log(reporter.formatTaskBreakdown(runResult.run));
          console.log('');
          logInfo('Results saved to .benchmarks/results.jsonl');
        }

        const exitCode = resolveBenchmarkRunExitCode(runResult);
        if (exitCode === 2) {
          logError(`Benchmark completed with no evaluable outcomes (${runResult.evaluableComparisons}/${runResult.run.aggregate.totalTasks} comparable task pairs).`);
        }

        process.exit(exitCode);
      } catch (error) {
        logError(error instanceof Error ? error.message : 'Benchmark run failed');
        process.exit(2);
      }
    });

  benchmarkCommand
    .command('report')
    .description('Generate ROI report from completed benchmark runs')
    .option('--run <id>', 'Run ID to report on; latest if omitted')
    .option('--format <type>', 'Output format (markdown|json)', 'markdown')
    .option('--team-size <n>', 'Team size for ROI estimates', '5')
    .option('--hourly-rate <n>', 'Hourly developer cost', '75')
    .action(async (options: ReportCommandOptions) => {
      try {
        const storage = new ResultStorage(process.cwd());
        const run = options.run ? await storage.getRunById(options.run) : await storage.getLatestRun();
        if (!run) {
          logError('No benchmark results found.');
          process.exit(1);
        }

        const runs = await storage.listRuns();
        const trend = runs.length >= 2 ? new TrendAnalyzer().analyze(runs).trend : undefined;
        const roi = new ROICalculator().generate(run, {
          teamSize: Number(options.teamSize ?? '5'),
          hourlyRate: Number(options.hourlyRate ?? '75'),
          trend,
        });

        const reporter = new ReportGenerator();
        const markdown = reporter.formatROIReportMarkdown(roi, run);
        await storage.writeROIReport(roi, markdown);

        if (options.format === 'json') {
          console.log(JSON.stringify(roi, null, 2));
        } else {
          console.log(markdown);
        }

        process.exit(0);
      } catch (error) {
        logError(error instanceof Error ? error.message : 'Failed to generate report');
        process.exit(1);
      }
    });

  benchmarkCommand
    .command('trend')
    .description('Display trend analysis across benchmark runs')
    .option('--runs <n>', 'Number of recent runs to analyze', '10')
    .option('--format <type>', 'Output format (human|json)', 'human')
    .action(async (options: TrendCommandOptions) => {
      try {
        const storage = new ResultStorage(process.cwd());
        const allRuns = await storage.listRuns();
        const requested = Number(options.runs ?? '10');
        const runs = [...allRuns]
          .sort((left, right) => right.timestamp.localeCompare(left.timestamp))
          .slice(0, requested)
          .reverse();

        if (runs.length < 2) {
          logError('Insufficient data for trend analysis (need at least 2 runs).');
          process.exit(1);
        }

        const analyzer = new TrendAnalyzer();
        const trend = analyzer.analyze(runs);
        if (options.format === 'json') {
          console.log(JSON.stringify(trend, null, 2));
        } else {
          console.log('Benchmark Trend Analysis');
          console.log(`  Runs analyzed: ${runs.length}`);
          console.log(`  Direction: ${trend.trend.direction}`);
          console.log(`  Slope: ${trend.trend.slope.toFixed(2)}`);
          console.log(`  EWMA: ${trend.trend.ewma.toFixed(2)}pp`);
          console.log(`  High variance: ${analyzer.isHighVariance(runs) ? 'yes' : 'no'}`);
          if (trend.trend.anomalies.length > 0) {
            console.log('  Anomalies:');
            for (const anomaly of trend.trend.anomalies) {
              console.log(`    - ${anomaly.runId} (${anomaly.metric}, z=${anomaly.zScore.toFixed(2)})`);
            }
          }
        }

        process.exit(0);
      } catch (error) {
        logError(error instanceof Error ? error.message : 'Trend analysis failed');
        process.exit(1);
      }
    });

  benchmarkCommand
    .command('list')
    .description('List available tasks in a corpus')
    .option('--corpus <path>', 'Path to corpus or default', 'default')
    .option('--category <types>', 'Comma-separated categories')
    .action(async (options: ListCommandOptions) => {
      try {
        const categories = options.category ? options.category.split(',').map(value => value.trim()) : [];
        const loader = new CorpusLoader(process.cwd());
        const corpus = await loader.load(options.corpus, categories);

        console.log(`Corpus: ${corpus.name} (${corpus.id}@${corpus.version})`);
        console.log(`Tasks: ${corpus.tasks.length}`);
        console.log('');
        for (const task of corpus.tasks) {
          console.log(`- ${task.id} [${task.category}] ${task.title}`);
        }

        process.exit(0);
      } catch (error) {
        logError(error instanceof Error ? error.message : 'Failed to list corpus tasks');
        process.exit(1);
      }
    });
}
