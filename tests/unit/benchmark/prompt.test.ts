import { describe, expect, it } from 'vitest';
import { buildPromptBundle, buildSystemPrompt, buildUserPrompt } from '../../../src/services/benchmark/prompt.js';
import type { BenchmarkTask } from '../../../src/models/benchmark.js';

const TASK: BenchmarkTask = {
  id: 'task-1',
  instanceId: 'instance',
  category: 'bug-fix',
  title: 'Fix task 1',
  issueDescription: 'Update `src/tasks/task-01.js` so the exported function returns value + 1.',
  codebaseRef: { repo: '.', ref: 'HEAD' },
  testCommand: 'node tests/run.js',
  testResultFormat: 'tap',
  failToPassTests: ['benchmark::task-1'],
  decisionRefs: [],
  difficulty: 'easy',
};

describe('prompt builder', () => {
  it('includes source file contents when provided', () => {
    const sourceFiles = {
      'src/tasks/task-01.js': 'export function solveTask01(value) {\n  return value + 0;\n}\n',
    };

    const prompt = buildUserPrompt(TASK, undefined, sourceFiles);

    expect(prompt).toContain('<source-files>');
    expect(prompt).toContain('<file path="src/tasks/task-01.js">');
    expect(prompt).toContain('return value + 0;');
    expect(prompt).toContain('</file>');
    expect(prompt).toContain('</source-files>');
  });

  it('omits source-files block when no files provided', () => {
    const prompt = buildUserPrompt(TASK);

    expect(prompt).not.toContain('<source-files>');
    expect(prompt).toContain('<issue>');
  });

  it('omits source-files block for empty map', () => {
    const prompt = buildUserPrompt(TASK, undefined, {});

    expect(prompt).not.toContain('<source-files>');
  });

  it('system prompt instructs use of provided source files', () => {
    const system = buildSystemPrompt();

    expect(system).toContain('provided source files');
  });

  it('bundle threads source files through', () => {
    const sourceFiles = {
      'src/a.js': 'const a = 1;\n',
    };

    const bundle = buildPromptBundle(TASK, undefined, sourceFiles);

    expect(bundle.user).toContain('<file path="src/a.js">');
    expect(bundle.user).toContain('const a = 1;');
  });

  it('places source files before decision context', () => {
    const sourceFiles = { 'src/a.js': 'code\n' };
    const context = {
      decisions: [{ id: 'ADR-001', title: 'Test', content: 'Content' }],
      summary: 'Summary',
    };

    const prompt = buildUserPrompt(TASK, context, sourceFiles);
    const sourceIdx = prompt.indexOf('<source-files>');
    const decisionIdx = prompt.indexOf('<decision-context>');

    expect(sourceIdx).toBeGreaterThan(-1);
    expect(decisionIdx).toBeGreaterThan(-1);
    expect(sourceIdx).toBeLessThan(decisionIdx);
  });
});
