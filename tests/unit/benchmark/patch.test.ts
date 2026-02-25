import { describe, expect, it } from 'vitest';
import { buildSingleFilePatch, extractUnifiedDiff, isUnifiedDiff } from '../../../src/services/benchmark/patch.js';

describe('patch extraction', () => {
  it('extracts a plain unified diff', () => {
    const text = '--- a/src/file.ts\n+++ b/src/file.ts\n@@ -1,1 +1,1 @@\n-old\n+new\n';
    const result = extractUnifiedDiff(text);

    expect(result.patch).toContain('--- a/src/file.ts');
    expect(result.extractionMethod).toBe('regex');
    expect(isUnifiedDiff(result.patch ?? '')).toBe(true);
  });

  it('extracts fenced unified diff', () => {
    const text = '```diff\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,1 +1,1 @@\n-old\n+new\n```';
    const result = extractUnifiedDiff(text);

    expect(result.patch).toContain('+++ b/src/a.ts');
    expect(['fence-strip', 'regex']).toContain(result.extractionMethod);
  });

  it('returns null patch when no unified diff is present', () => {
    const result = extractUnifiedDiff('no diff here');
    expect(result.patch).toBeNull();
    expect(result.extractionMethod).toBe('none');
  });

  it('builds single-file fallback patch', () => {
    const patch = buildSingleFilePatch('src/a.ts', 'old', 'new');
    expect(patch).toContain('--- a/src/a.ts');
    expect(patch).toContain('+++ b/src/a.ts');
  });
});
