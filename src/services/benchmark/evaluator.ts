import { execFile, spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import type {
  BenchmarkTask,
  TaskResultStatus,
  TestResult,
} from '../../models/benchmark.js';
import { DEFAULT_BENCHMARK_TIMEOUT_MS } from './constants.js';
import { evaluateTestOutcomes, parseTestResults } from './parser.js';

const execFileAsync = promisify(execFile);

export interface EvaluationResult {
  status: TaskResultStatus;
  resolved: boolean;
  failToPassResults: TestResult[];
  passToPassResults: TestResult[];
  regressionCount: number;
  evaluationTimeMs: number;
  error?: string;
}

async function runCommand(cwd: string, command: string, timeoutMs: number): Promise<string> {
  const { stdout, stderr } = await execFileAsync('bash', ['-c', command], {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
    timeout: timeoutMs,
  });

  return `${stdout}${stderr}`.trim();
}

async function applyPatch(cwd: string, patch: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn('git', ['apply', '--whitespace=nowarn', '-'], { cwd });
    let stderr = '';

    child.stderr.on('data', chunk => {
      stderr += String(chunk);
    });

    child.on('error', error => {
      reject(error);
    });

    child.on('close', code => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(stderr || `git apply failed with code ${code}`));
    });

    child.stdin.write(patch);
    child.stdin.end();
  });
}

export class TaskEvaluator {
  constructor(private readonly timeoutMs: number = DEFAULT_BENCHMARK_TIMEOUT_MS) {}

  async captureBaseline(task: BenchmarkTask, worktreePath: string): Promise<TestResult[]> {
    const baselineRaw = await runCommand(worktreePath, task.testCommand, this.timeoutMs);
    return parseTestResults(baselineRaw, task.testResultFormat);
  }

  async evaluate(task: BenchmarkTask, worktreePath: string, patch: string | null): Promise<EvaluationResult> {
    const start = performance.now();

    if (!patch) {
      return {
        status: 'no-patch',
        resolved: false,
        failToPassResults: task.failToPassTests.map(name => ({
          testName: name,
          passed: false,
          error: 'No patch generated',
        })),
        passToPassResults: [],
        regressionCount: 0,
        evaluationTimeMs: performance.now() - start,
      };
    }

    try {
      const baseline = await this.captureBaseline(task, worktreePath);

      await applyPatch(worktreePath, patch);
      const patchedRaw = await runCommand(worktreePath, task.testCommand, this.timeoutMs);
      const patched = await parseTestResults(patchedRaw, task.testResultFormat);

      const evaluated = evaluateTestOutcomes(baseline, patched, task.failToPassTests);

      return {
        status: evaluated.status,
        resolved: evaluated.resolved,
        failToPassResults: evaluated.failToPassResults,
        passToPassResults: evaluated.passToPassResults,
        regressionCount: evaluated.regressionCount,
        evaluationTimeMs: performance.now() - start,
      };
    } catch (error) {
      return {
        status: 'error',
        resolved: false,
        failToPassResults: [],
        passToPassResults: [],
        regressionCount: 0,
        evaluationTimeMs: performance.now() - start,
        error: error instanceof Error ? error.message : 'Task evaluation failed',
      };
    }
  }
}
