import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import {
  BenchmarkConfigurationSchema,
  type AggregateMetrics,
  type BenchmarkProgressEvent,
  type BenchmarkRun,
  type BenchmarkRunOptions,
  type ComparisonResult,
  type DecisionContext,
  type RunThresholdResult,
  type TaskResult,
  type BenchmarkTask,
} from '../../models/benchmark.js';
import { CorpusLoader } from './corpus.js';
import { TaskEvaluator } from './evaluator.js';
import { WorktreeManager } from './isolation.js';
import { AIProvider } from './provider.js';
import type { SourceFileMap } from './prompt.js';
import { findMissingApiKeyEnv, resolveApiKeyEnvForModel } from './provider-selection.js';
import { ResultStorage } from './storage.js';
import {
  DEFAULT_CORPUS_ID,
  DEFAULT_CORPUS_PATH,
  DEFAULT_PROVIDER_MODEL,
  DEFAULT_PROVIDER_API_ENV,
  BENCHMARK_VERSION,
} from './constants.js';

const execFileAsync = promisify(execFile);
const NON_EVALUABLE_STATUSES = new Set(['error', 'inconclusive', 'skipped']);

const FILE_PATH_RE = /`([^`]+\.[a-zA-Z0-9]+)`/g;

async function readSourceFiles(worktreePath: string, issueDescription: string): Promise<SourceFileMap> {
  const sourceFiles: SourceFileMap = {};
  const seen = new Set<string>();

  for (const match of issueDescription.matchAll(FILE_PATH_RE)) {
    const filePath = match[1];
    if (seen.has(filePath)) continue;
    seen.add(filePath);

    try {
      const content = await readFile(join(worktreePath, filePath), 'utf8');
      sourceFiles[filePath] = content;
    } catch {
      // File doesn't exist in worktree — skip silently.
    }
  }

  return sourceFiles;
}

interface ConditionExecution {
  result: TaskResult;
}

async function runCommand(cwd: string, command: string): Promise<void> {
  await execFileAsync('bash', ['-c', command], {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
  });
}

async function listFilesRecursive(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFilesRecursive(fullPath));
      continue;
    }

    if (entry.isFile() && fullPath.endsWith('.md')) {
      files.push(fullPath);
    }
  }

  return files;
}

async function readDecisionById(basePath: string, decisionId: string): Promise<{ id: string; title: string; content: string } | null> {
  const decisionsRoot = join(basePath, '.decisions');
  let files: string[] = [];
  try {
    files = await listFilesRecursive(decisionsRoot);
  } catch {
    return null;
  }

  for (const file of files) {
    const content = await readFile(file, 'utf8');
    if (!content.includes(decisionId)) {
      continue;
    }

    const titleMatch = content.match(/^#\s+(.+)$/m);
    return {
      id: decisionId,
      title: titleMatch?.[1] ?? decisionId,
      content,
    };
  }

  return null;
}

async function buildDecisionContext(basePath: string, task: BenchmarkTask): Promise<DecisionContext | undefined> {
  if (!task.decisionRefs || task.decisionRefs.length === 0) {
    return undefined;
  }

  const decisions = [] as Array<{ id: string; title: string; content: string }>;
  for (const decisionId of task.decisionRefs) {
    const found = await readDecisionById(basePath, decisionId);
    if (found) {
      decisions.push(found);
    }
  }

  if (decisions.length === 0) {
    return undefined;
  }

  return {
    decisions,
    summary: `Injected ${decisions.length} relevant decision record(s).`,
  };
}

function buildAggregate(results: ComparisonResult[]): AggregateMetrics {
  const totalTasks = results.length;
  const vanillaResolved = results.filter(result => result.vanilla.resolved).length;
  const accreteResolved = results.filter(result => result.accrete.resolved).length;
  const inconclusiveTasks = results.filter(result =>
    result.vanilla.status === 'inconclusive' || result.accrete.status === 'inconclusive').length;
  const skippedTasks = results.filter(result =>
    result.vanilla.status === 'skipped' || result.accrete.status === 'skipped').length;

  const vanillaResolveRate = totalTasks === 0 ? 0 : vanillaResolved / totalTasks;
  const accreteResolveRate = totalTasks === 0 ? 0 : accreteResolved / totalTasks;

  return {
    totalTasks,
    vanillaResolveRate,
    accreteResolveRate,
    accreteDelta: (accreteResolveRate - vanillaResolveRate) * 100,
    vanillaResolved,
    accreteResolved,
    inconclusiveTasks,
    skippedTasks,
  };
}

function evaluateThresholds(aggregate: AggregateMetrics, minAccreteDelta?: number, minResolveRate?: number): RunThresholdResult {
  const reasons: string[] = [];

  if (typeof minAccreteDelta === 'number' && aggregate.accreteDelta < minAccreteDelta) {
    reasons.push(`Accrete delta ${aggregate.accreteDelta.toFixed(1)} is below threshold ${minAccreteDelta.toFixed(1)}`);
  }

  if (typeof minResolveRate === 'number') {
    const percent = aggregate.accreteResolveRate * 100;
    if (percent < minResolveRate) {
      reasons.push(`Accrete resolve rate ${percent.toFixed(1)} is below threshold ${minResolveRate.toFixed(1)}`);
    }
  }

  return {
    passed: reasons.length === 0,
    reasons,
  };
}

async function mapWithConcurrency<T, U>(items: T[], limit: number, mapper: (item: T, index: number) => Promise<U>): Promise<U[]> {
  const results = new Array<U>(items.length);
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await mapper(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, () => worker());
  await Promise.all(workers);
  return results;
}

export interface BenchmarkRunResult {
  run: BenchmarkRun;
  thresholdResult: RunThresholdResult;
  baselineOnly: boolean;
  executionHealthy: boolean;
  evaluableComparisons: number;
}

export function resolveBenchmarkRunExitCode(result: Pick<BenchmarkRunResult, 'executionHealthy' | 'thresholdResult'>): 0 | 1 | 2 {
  if (!result.executionHealthy) {
    return 2;
  }

  return result.thresholdResult.passed ? 0 : 1;
}

export class BenchmarkRunner {
  private readonly corpusLoader: CorpusLoader;
  private readonly evaluator: TaskEvaluator;
  private readonly storage: ResultStorage;
  private readonly worktreeManager: WorktreeManager;

  constructor(private readonly basePath: string) {
    this.corpusLoader = new CorpusLoader(basePath);
    this.evaluator = new TaskEvaluator();
    this.storage = new ResultStorage(basePath);
    this.worktreeManager = new WorktreeManager(basePath);
  }

  private emit(onProgress: BenchmarkRunOptions['onProgress'], event: BenchmarkProgressEvent): void {
    if (onProgress) {
      onProgress(event);
    }
  }

  private resolveTaskRepoPath(task: BenchmarkTask, corpusPath: string): string {
    if (task.codebaseRef.repo === '.') {
      return this.basePath;
    }

    if (isAbsolute(task.codebaseRef.repo)) {
      return task.codebaseRef.repo;
    }

    return resolve(corpusPath, task.codebaseRef.repo);
  }

  private async executeCondition(
    task: BenchmarkTask,
    worktreePath: string,
    provider: AIProvider,
    condition: 'vanilla' | 'accrete',
    context: DecisionContext | undefined,
    sourceFiles: SourceFileMap,
  ): Promise<ConditionExecution> {
    const generated = await provider.generatePatch(task, context, sourceFiles);
    if (generated.error) {
      return {
        result: {
          taskId: task.id,
          condition,
          resolved: false,
          status: 'inconclusive',
          patch: generated.patch ?? undefined,
          failToPassResults: [],
          passToPassResults: [],
          regressionCount: 0,
          generationTimeMs: generated.durationMs,
          evaluationTimeMs: 0,
          tokenUsage: generated.tokenUsage,
          injectedContext: context?.decisions.map(decision => decision.id),
          error: generated.error,
        },
      };
    }

    const evaluated = await this.evaluator.evaluate(task, worktreePath, generated.patch);

    return {
      result: {
        taskId: task.id,
        condition,
        resolved: evaluated.resolved,
        status: evaluated.status,
        patch: generated.patch ?? undefined,
        failToPassResults: evaluated.failToPassResults,
        passToPassResults: evaluated.passToPassResults,
        regressionCount: evaluated.regressionCount,
        generationTimeMs: generated.durationMs,
        evaluationTimeMs: evaluated.evaluationTimeMs,
        tokenUsage: generated.tokenUsage,
        injectedContext: context?.decisions.map(decision => decision.id),
        error: evaluated.error,
      },
    };
  }

  async run(options: BenchmarkRunOptions): Promise<BenchmarkRunResult> {
    const config = BenchmarkConfigurationSchema.parse({
      taskCorpus: options.corpus ?? DEFAULT_CORPUS_ID,
      categoryFilters: options.categories ?? [],
      provider: {
        model: options.provider.model || DEFAULT_PROVIDER_MODEL,
        apiKeyEnv: options.provider.apiKeyEnv || resolveApiKeyEnvForModel(options.provider.model || DEFAULT_PROVIDER_MODEL),
        maxTokens: options.provider.maxTokens,
        temperature: options.provider.temperature,
      },
      concurrency: options.concurrency ?? 1,
      thresholds: options.thresholds,
      isolation: options.isolation ?? 'worktree',
      outputFormat: options.output ?? 'human',
    });

    const provider = new AIProvider(config.provider);
    const missingApiKeyEnv = findMissingApiKeyEnv(config.provider.model, config.provider.apiKeyEnv ?? DEFAULT_PROVIDER_API_ENV);
    if (missingApiKeyEnv) {
      throw new Error(`Missing API key env var: ${missingApiKeyEnv}`);
    }

    const loadedCorpus = await this.corpusLoader.loadWithContext(
      config.taskCorpus || DEFAULT_CORPUS_PATH,
      config.categoryFilters,
    );
    const corpus = loadedCorpus.corpus;

    if (corpus.tasks.length === 0) {
      throw new Error('No tasks available after corpus filtering.');
    }

    const runId = randomUUID();
    const started = performance.now();
    const startTimestamp = new Date().toISOString();

    let baselineOnly = true;
    let completedTasks = 0;
    const totalTasks = corpus.tasks.length;

    const estimateEtaMs = (): number | undefined => {
      if (completedTasks === 0) {
        return undefined;
      }

      const elapsed = performance.now() - started;
      const avgPerTask = elapsed / completedTasks;
      return Math.max(0, avgPerTask * (totalTasks - completedTasks));
    };

    const comparisons = await mapWithConcurrency(corpus.tasks, config.concurrency, async (task, index) => {
      const progressBase = { current: index + 1, total: totalTasks, etaMs: estimateEtaMs() };
      const taskRepoPath = this.resolveTaskRepoPath(task, loadedCorpus.corpusPath);
      const context = await buildDecisionContext(taskRepoPath, task);
      if (context && context.decisions.length > 0) {
        baselineOnly = false;
      }

      const worktree = await this.worktreeManager.create(task.id, task.codebaseRef.ref, taskRepoPath);

      try {
        if (task.codebaseRef.setupCommand) {
          try {
            await runCommand(worktree.worktreePath, task.codebaseRef.setupCommand);
          } catch (error) {
            const skipResult = {
              taskId: task.id,
              condition: 'vanilla' as const,
              resolved: false,
              status: 'skipped' as const,
              failToPassResults: [],
              passToPassResults: [],
              regressionCount: 0,
              generationTimeMs: 0,
              evaluationTimeMs: 0,
              tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
              error: error instanceof Error ? error.message : 'Setup command failed',
            };

            completedTasks += 1;
            return {
              taskId: task.id,
              taskTitle: task.title,
              category: task.category,
              vanilla: skipResult,
              accrete: { ...skipResult, condition: 'accrete' as const },
              delta: {
                resolvedImproved: false,
                resolvedRegressed: false,
                timeDeltaMs: 0,
                tokenDelta: 0,
              },
            };
          }
        }

        const sourceFiles = await readSourceFiles(worktree.worktreePath, task.issueDescription);

        this.emit(options.onProgress, {
          event: 'task_start',
          taskId: task.id,
          condition: 'vanilla',
          progress: progressBase,
        });

        const vanilla = await this.executeCondition(task, worktree.worktreePath, provider, 'vanilla', undefined, sourceFiles);

        this.emit(options.onProgress, {
          event: 'task_complete',
          taskId: task.id,
          condition: 'vanilla',
          status: vanilla.result.status,
          progress: progressBase,
        });

        await this.worktreeManager.reset(worktree);

        this.emit(options.onProgress, {
          event: 'task_start',
          taskId: task.id,
          condition: 'accrete',
          progress: progressBase,
        });

        const accrete = await this.executeCondition(task, worktree.worktreePath, provider, 'accrete', context, sourceFiles);

        this.emit(options.onProgress, {
          event: 'task_complete',
          taskId: task.id,
          condition: 'accrete',
          status: accrete.result.status,
          progress: { ...progressBase, etaMs: estimateEtaMs() },
        });

        completedTasks += 1;

        return {
          taskId: task.id,
          taskTitle: task.title,
          category: task.category,
          vanilla: vanilla.result,
          accrete: accrete.result,
          delta: {
            resolvedImproved: !vanilla.result.resolved && accrete.result.resolved,
            resolvedRegressed: vanilla.result.resolved && !accrete.result.resolved,
            timeDeltaMs: accrete.result.generationTimeMs - vanilla.result.generationTimeMs,
            tokenDelta: accrete.result.tokenUsage.totalTokens - vanilla.result.tokenUsage.totalTokens,
          },
        };
      } finally {
        await this.worktreeManager.cleanup(worktree);
      }
    });

    const aggregate = buildAggregate(comparisons);
    const evaluableComparisons = comparisons.filter(item =>
      !NON_EVALUABLE_STATUSES.has(item.vanilla.status) &&
      !NON_EVALUABLE_STATUSES.has(item.accrete.status),
    ).length;
    const executionHealthy = evaluableComparisons > 0;

    const run: BenchmarkRun = {
      runId,
      timestamp: startTimestamp,
      duration: performance.now() - started,
      configuration: config,
      corpusId: corpus.id,
      corpusVersion: corpus.version,
      results: comparisons,
      aggregate,
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        accreteVersion: BENCHMARK_VERSION,
        isolationTier: config.isolation,
      },
    };

    await this.storage.appendRun(run);

    this.emit(options.onProgress, {
      event: 'run_complete',
      runId,
      aggregate,
    });

    return {
      run,
      baselineOnly,
      executionHealthy,
      evaluableComparisons,
      thresholdResult: evaluateThresholds(
        aggregate,
        config.thresholds?.minAccreteDelta,
        config.thresholds?.minResolveRate,
      ),
    };
  }
}

export { evaluateThresholds };
