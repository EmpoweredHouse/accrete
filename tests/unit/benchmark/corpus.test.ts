import { describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CorpusLoader } from '../../../src/services/benchmark/corpus.js';

describe('corpus loader', () => {
  it('loads default corpus', async () => {
    const loader = new CorpusLoader(process.cwd());
    const corpus = await loader.load('default');
    expect(corpus.id).toBe('default');
    expect(corpus.tasks.length).toBeGreaterThan(0);
  });

  it('filters by category', async () => {
    const loader = new CorpusLoader(process.cwd());
    const corpus = await loader.load('default', ['bug-fix']);
    expect(corpus.tasks.every(task => task.category === 'bug-fix')).toBe(true);
  });

  it('falls back to bundled default corpus when project corpus is missing', async () => {
    const workspace = await mkdtemp(join(tmpdir(), 'accrete-corpus-fallback-'));

    try {
      const loader = new CorpusLoader(workspace);
      const loaded = await loader.loadWithContext('default');

      expect(loaded.source).toBe('bundled');
      expect(loaded.corpus.tasks.length).toBeGreaterThan(0);
      expect(loaded.corpusPath).toContain('templates/benchmark/default/corpus');
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  });

  it('prefers project default corpus when present', async () => {
    const workspace = await mkdtemp(join(tmpdir(), 'accrete-corpus-project-'));
    const corpusDir = join(workspace, '.benchmarks', 'corpus');
    const tasksDir = join(corpusDir, 'tasks');

    try {
      await mkdir(tasksDir, { recursive: true });
      await writeFile(join(corpusDir, 'corpus.json'), JSON.stringify({
        id: 'custom-project-default',
        name: 'Project Default Corpus',
        version: '1.0.0',
      }, null, 2));

      await writeFile(join(tasksDir, 'task-01.json'), JSON.stringify({
        id: 'task-01',
        instanceId: 'instance-01',
        category: 'bug-fix',
        title: 'Local task',
        issueDescription: 'Fix local task',
        codebaseRef: {
          repo: '.',
          ref: 'HEAD',
        },
        testCommand: 'echo \"ok 1 - benchmark::task-01\"',
        testResultFormat: 'tap',
        failToPassTests: ['benchmark::task-01'],
        decisionRefs: [],
      }, null, 2));

      const loader = new CorpusLoader(workspace);
      const loaded = await loader.loadWithContext('default');

      expect(loaded.source).toBe('project');
      expect(loaded.corpus.id).toBe('custom-project-default');
      expect(loaded.corpus.tasks).toHaveLength(1);
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  });
});
