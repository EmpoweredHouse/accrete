import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { TaskEvaluator } from '../../../src/services/benchmark/evaluator.js';

const execFileAsync = promisify(execFile);

async function createGitRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'accrete-benchmark-evaluator-'));
  await writeFile(join(dir, 'a.txt'), 'old\n', 'utf8');
  await execFileAsync('git', ['init'], { cwd: dir });
  await execFileAsync('git', ['config', 'user.email', 'bench@example.com'], { cwd: dir });
  await execFileAsync('git', ['config', 'user.name', 'Benchmark Bot'], { cwd: dir });
  await execFileAsync('git', ['add', 'a.txt'], { cwd: dir });
  await execFileAsync('git', ['-c', 'commit.gpgsign=false', 'commit', '-m', 'init'], { cwd: dir });
  return dir;
}

function patchOldToNew(): string {
  return [
    '--- a/a.txt',
    '+++ b/a.txt',
    '@@ -1 +1 @@',
    '-old',
    '+new',
    '',
  ].join('\n');
}

describe('task evaluator', () => {
  it('returns no-patch when no patch is provided', async () => {
    const evaluator = new TaskEvaluator(2000);
    const result = await evaluator.evaluate({
      id: 'task-1',
      instanceId: 'instance',
      category: 'bug-fix',
      title: 't',
      issueDescription: 'd',
      codebaseRef: { repo: '.', ref: 'HEAD' },
      testCommand: 'echo "[]"',
      testResultFormat: 'json',
      failToPassTests: ['a'],
      decisionRefs: [],
      difficulty: 'easy',
    }, process.cwd(), null);

    expect(result.status).toBe('no-patch');
    expect(result.resolved).toBe(false);
  });

  it('parses non-zero baseline exits and still evaluates outcomes', async () => {
    const repo = await createGitRepo();
    const evaluator = new TaskEvaluator(2000);

    try {
      const command = [
        'node -e',
        `"const fs=require('node:fs');`,
        `const value=fs.readFileSync('a.txt','utf8').trim();`,
        `console.log('TAP version 13');`,
        `console.log('1..2');`,
        `console.log('ok 1 - benchmark::sanity');`,
        `if (value==='new') {`,
        `  console.log('ok 2 - benchmark::task-1');`,
        `  process.exit(0);`,
        `}`,
        `console.log('not ok 2 - benchmark::task-1');`,
        `process.exit(1);"`,
      ].join(' ');

      const result = await evaluator.evaluate({
        id: 'task-1',
        instanceId: 'instance',
        category: 'bug-fix',
        title: 't',
        issueDescription: 'd',
        codebaseRef: { repo: '.', ref: 'HEAD' },
        testCommand: command,
        testResultFormat: 'tap',
        failToPassTests: ['benchmark::task-1'],
        decisionRefs: [],
        difficulty: 'easy',
      }, repo, patchOldToNew());

      expect(result.status).toBe('resolved');
      expect(result.resolved).toBe(true);
      expect(result.failToPassResults).toHaveLength(1);
      expect(result.failToPassResults[0].passed).toBe(true);
    } finally {
      await rm(repo, { recursive: true, force: true });
    }
  });

  it('returns error with parse diagnostics for malformed json output', async () => {
    const repo = await createGitRepo();
    const evaluator = new TaskEvaluator(2000);

    try {
      const result = await evaluator.evaluate({
        id: 'task-1',
        instanceId: 'instance',
        category: 'bug-fix',
        title: 't',
        issueDescription: 'd',
        codebaseRef: { repo: '.', ref: 'HEAD' },
        testCommand: 'node -e "console.log(\'{invalid\')"',
        testResultFormat: 'json',
        failToPassTests: ['benchmark::task-1'],
        decisionRefs: [],
        difficulty: 'easy',
      }, repo, patchOldToNew());

      expect(result.status).toBe('error');
      expect(result.error).toContain('Failed to parse baseline json test results');
    } finally {
      await rm(repo, { recursive: true, force: true });
    }
  });

  it('returns error when test command times out', async () => {
    const repo = await createGitRepo();
    const evaluator = new TaskEvaluator(100);

    try {
      const result = await evaluator.evaluate({
        id: 'task-1',
        instanceId: 'instance',
        category: 'bug-fix',
        title: 't',
        issueDescription: 'd',
        codebaseRef: { repo: '.', ref: 'HEAD' },
        testCommand: 'node -e "setTimeout(() => {}, 1000)"',
        testResultFormat: 'tap',
        failToPassTests: ['benchmark::task-1'],
        decisionRefs: [],
        difficulty: 'easy',
      }, repo, patchOldToNew());

      expect(result.status).toBe('error');
      expect(result.error).toContain('timed out');
    } finally {
      await rm(repo, { recursive: true, force: true });
    }
  });

  it('returns error when patch is completely invalid', async () => {
    const repo = await createGitRepo();
    const evaluator = new TaskEvaluator(2000);

    try {
      const result = await evaluator.evaluate({
        id: 'task-1',
        instanceId: 'instance',
        category: 'bug-fix',
        title: 't',
        issueDescription: 'd',
        codebaseRef: { repo: '.', ref: 'HEAD' },
        testCommand: 'echo "ok 1 - benchmark::task-1"',
        testResultFormat: 'tap',
        failToPassTests: ['benchmark::task-1'],
        decisionRefs: [],
        difficulty: 'easy',
      }, repo, 'not a valid patch at all\n');

      expect(result.status).toBe('error');
      expect(result.error).toContain('No valid patches');
    } finally {
      await rm(repo, { recursive: true, force: true });
    }
  });
});
