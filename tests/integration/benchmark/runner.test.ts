import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ResultStorage } from '../../../src/services/benchmark/storage.js';

describe('benchmark storage integration', () => {
  it('writes and reads run records from jsonl', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'accrete-bench-'));

    try {
      const storage = new ResultStorage(dir);
      await storage.appendRun({
        runId: 'run-1',
        timestamp: new Date().toISOString(),
        duration: 10,
        configuration: {
          taskCorpus: 'default',
          categoryFilters: [],
          provider: { model: 'claude', maxTokens: 100, temperature: 0 },
          concurrency: 1,
          isolation: 'worktree',
          outputFormat: 'human',
        },
        corpusId: 'default',
        corpusVersion: '1.0.0',
        results: [],
        aggregate: {
          totalTasks: 0,
          vanillaResolveRate: 0,
          accreteResolveRate: 0,
          accreteDelta: 0,
          vanillaResolved: 0,
          accreteResolved: 0,
          inconclusiveTasks: 0,
          skippedTasks: 0,
        },
        environment: {
          nodeVersion: process.version,
          platform: process.platform,
          accreteVersion: '1.0.0',
          isolationTier: 'worktree',
        },
      });

      const latest = await storage.getLatestRun();
      expect(latest?.runId).toBe('run-1');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
