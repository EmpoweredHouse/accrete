import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { CorpusLoader } from '../../../src/services/benchmark/corpus.js';
import { TaskEvaluator } from '../../../src/services/benchmark/evaluator.js';
import { WorktreeManager } from '../../../src/services/benchmark/isolation.js';
import { resolveBenchmarkRunExitCode } from '../../../src/services/benchmark/runner.js';

describe('benchmark execution health integration', () => {
  it('returns exit code 2 when no evaluable outcomes exist', () => {
    const exitCode = resolveBenchmarkRunExitCode({
      executionHealthy: false,
      thresholdResult: {
        passed: false,
        reasons: ['No evaluable tasks'],
      },
    });

    expect(exitCode).toBe(2);
  });

  it('loads bundled default corpus when workspace has no local corpus', async () => {
    const workspace = await mkdtemp(join(tmpdir(), 'accrete-benchmark-integration-'));

    try {
      const loader = new CorpusLoader(workspace);
      const loaded = await loader.loadWithContext('default');

      expect(loaded.source).toBe('bundled');
      expect(loaded.corpus.tasks).toHaveLength(20);
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  });

  it('evaluates a fixture task successfully via snapshot isolation', async () => {
    const workspace = await mkdtemp(join(tmpdir(), 'accrete-benchmark-fixture-'));
    const loader = new CorpusLoader(workspace);
    const loaded = await loader.loadWithContext('default');
    const task = loaded.corpus.tasks.find(item => item.id === 'task-01');
    const fixtureRepo = resolve(loaded.corpusPath, '../repo');
    const worktreeManager = new WorktreeManager(process.cwd());
    const evaluator = new TaskEvaluator(4000);

    if (!task) {
      throw new Error('task-01 missing from default corpus');
    }

    const context = await worktreeManager.create(task.id, task.codebaseRef.ref, fixtureRepo);

    try {
      expect(context.mode).toBe('snapshot');

      const result = await evaluator.evaluate(task, context.worktreePath, [
        '--- a/src/tasks/task-01.js',
        '+++ b/src/tasks/task-01.js',
        '@@ -1,3 +1,3 @@',
        ' export function solveTask01(value) {',
        '-  return value + 0;',
        '+  return value + 1;',
        ' }',
        '',
      ].join('\n'));

      expect(result.status).toBe('resolved');
      expect(result.resolved).toBe(true);
      expect(result.failToPassResults[0]?.testName).toBe('benchmark::task-01');
      expect(result.failToPassResults[0]?.passed).toBe(true);
    } finally {
      await worktreeManager.cleanup(context);
      await rm(workspace, { recursive: true, force: true });
    }
  });
});
