import { execFile, spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import type {
  BenchmarkTask,
  TaskResultStatus,
  TestResult,
} from '../../models/benchmark.js';
import { DEFAULT_BENCHMARK_TIMEOUT_MS } from './constants.js';
import { evaluateTestOutcomes, parseTestResults } from './parser.js';

export interface EvaluationResult {
  status: TaskResultStatus;
  resolved: boolean;
  failToPassResults: TestResult[];
  passToPassResults: TestResult[];
  regressionCount: number;
  evaluationTimeMs: number;
  error?: string;
}

interface CommandRunResult {
  stdout: string;
  stderr: string;
  combinedOutput: string;
  exitCode: number | null;
  timedOut: boolean;
}

interface ExecError extends Error {
  code?: number | string;
  signal?: NodeJS.Signals | null;
  killed?: boolean;
}

function didTimeout(error: ExecError | null): boolean {
  if (!error) {
    return false;
  }

  if (error.code === 'ETIMEDOUT') {
    return true;
  }

  if (error.killed && error.signal === 'SIGTERM') {
    return true;
  }

  const message = error.message.toLowerCase();
  return message.includes('timed out');
}

async function runCommand(cwd: string, command: string, timeoutMs: number): Promise<CommandRunResult> {
  return await new Promise<CommandRunResult>(resolve => {
    execFile('bash', ['-c', command], {
      cwd,
      maxBuffer: 10 * 1024 * 1024,
      timeout: timeoutMs,
    }, (error, stdout, stderr) => {
      const typedError = error as ExecError | null;
      const timedOut = didTimeout(typedError);
      const exitCode = typeof typedError?.code === 'number'
        ? typedError.code
        : typedError
          ? null
          : 0;

      resolve({
        stdout: stdout ?? '',
        stderr: stderr ?? '',
        combinedOutput: `${stdout ?? ''}${stderr ?? ''}`.trim(),
        exitCode: timedOut ? null : exitCode,
        timedOut,
      });
    });
  });
}

async function applyPatchWithArgs(cwd: string, patch: string, args: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn('git', args, { cwd });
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

async function applyPatch(cwd: string, patch: string): Promise<void> {
  const strategies: string[][] = [
    ['apply', '--whitespace=nowarn', '-'],
    ['apply', '--whitespace=nowarn', '-C1', '-'],
  ];

  let lastError: Error | null = null;

  for (const args of strategies) {
    try {
      await applyPatchWithArgs(cwd, patch, args);
      return;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw lastError!;
}

export class TaskEvaluator {
  constructor(private readonly timeoutMs: number = DEFAULT_BENCHMARK_TIMEOUT_MS) {}

  private async parseRunOutput(task: BenchmarkTask, run: CommandRunResult, phase: 'baseline' | 'patched'): Promise<TestResult[]> {
    if (run.timedOut) {
      throw new Error(`${phase} test command timed out after ${this.timeoutMs}ms`);
    }

    const raw = task.testResultFormat === 'json'
      ? run.stdout.trim()
      : run.combinedOutput;

    if (!raw) {
      throw new Error(
        `No ${phase} ${task.testResultFormat} test output captured (exit code ${run.exitCode ?? 'unknown'})`,
      );
    }

    let parsed: TestResult[];
    try {
      parsed = await parseTestResults(raw, task.testResultFormat);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown parse error';
      const jsonSource = task.testResultFormat === 'json' ? ' from stdout' : '';
      throw new Error(`Failed to parse ${phase} ${task.testResultFormat} test results${jsonSource}: ${reason}`);
    }

    if (parsed.length === 0) {
      throw new Error(
        `Parsed zero ${phase} test results (${task.testResultFormat}, exit code ${run.exitCode ?? 'unknown'})`,
      );
    }

    return parsed;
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
      const baselineRun = await runCommand(worktreePath, task.testCommand, this.timeoutMs);
      const baseline = await this.parseRunOutput(task, baselineRun, 'baseline');

      await applyPatch(worktreePath, patch);
      const patchedRun = await runCommand(worktreePath, task.testCommand, this.timeoutMs);
      const patched = await this.parseRunOutput(task, patchedRun, 'patched');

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
