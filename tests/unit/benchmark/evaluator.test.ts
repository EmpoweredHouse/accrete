import { describe, expect, it } from 'vitest';
import { TaskEvaluator } from '../../../src/services/benchmark/evaluator.js';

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
});
