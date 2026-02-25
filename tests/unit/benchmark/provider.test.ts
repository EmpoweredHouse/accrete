import { describe, expect, it } from 'vitest';
import { AIProvider } from '../../../src/services/benchmark/provider.js';

describe('AI provider', () => {
  it('returns error when API key env var is missing', async () => {
    const provider = new AIProvider({
      model: 'claude-sonnet-4-5-20250514',
      apiKeyEnv: 'MISSING_KEY_FOR_TEST',
      maxTokens: 10,
      temperature: 0,
    });

    delete process.env.MISSING_KEY_FOR_TEST;

    const result = await provider.generatePatch({
      id: 'task-1',
      instanceId: 'instance',
      category: 'bug-fix',
      title: 'Task',
      issueDescription: 'Fix issue',
      codebaseRef: { repo: '.', ref: 'HEAD' },
      testCommand: 'npm test',
      testResultFormat: 'json',
      failToPassTests: ['A'],
      decisionRefs: [],
      difficulty: 'easy',
    });

    expect(result.error).toContain('Missing API key env var');
    expect(result.patch).toBeNull();
  });
});
