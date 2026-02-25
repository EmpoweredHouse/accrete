import { describe, expect, it } from 'vitest';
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
});
