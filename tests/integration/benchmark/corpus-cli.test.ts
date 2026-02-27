import { describe, expect, it } from 'vitest';
import { CorpusLoader } from '../../../src/services/benchmark/corpus.js';

describe('corpus + list integration', () => {
  it('lists tasks from default corpus', async () => {
    const loader = new CorpusLoader(process.cwd());
    const tasks = await loader.list('default');
    expect(tasks.length).toBe(20);
  });
});
