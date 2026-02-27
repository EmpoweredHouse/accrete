import { describe, expect, it } from 'vitest';
import { buildSingleFilePatch, extractUnifiedDiff, isUnifiedDiff, repairHunkHeaders } from '../../../src/services/benchmark/patch.js';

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

  it('plain diff extraction always ends with trailing newline', () => {
    const text = '--- a/f.ts\n+++ b/f.ts\n@@ -1,1 +1,1 @@\n-old\n+new';
    const result = extractUnifiedDiff(text);
    expect(result.patch).not.toBeNull();
    expect(result.patch!.endsWith('\n')).toBe(true);
  });

  it('fenced diff extraction ends with trailing newline', () => {
    const text = '```diff\n--- a/f.ts\n+++ b/f.ts\n@@ -1,1 +1,1 @@\n-old\n+new\n```';
    const result = extractUnifiedDiff(text);
    expect(result.patch).not.toBeNull();
    expect(result.patch!.endsWith('\n')).toBe(true);
  });

  it('mid-text diff extraction ends with trailing newline', () => {
    const text = 'Here is the fix:\n--- a/f.ts\n+++ b/f.ts\n@@ -1,1 +1,1 @@\n-old\n+new';
    const result = extractUnifiedDiff(text);
    expect(result.patch).not.toBeNull();
    expect(result.patch!.endsWith('\n')).toBe(true);
  });

  it('does not produce double trailing newlines', () => {
    const text = '--- a/f.ts\n+++ b/f.ts\n@@ -1,1 +1,1 @@\n-old\n+new\n';
    const result = extractUnifiedDiff(text);
    expect(result.patch).not.toBeNull();
    expect(result.patch!.endsWith('\n')).toBe(true);
    expect(result.patch!.endsWith('\n\n')).toBe(false);
  });

  it('strips trailing fence and preserves trailing newline', () => {
    const text = '--- a/f.ts\n+++ b/f.ts\n@@ -1,1 +1,1 @@\n-old\n+new\n```\nSome commentary';
    const result = extractUnifiedDiff(text);
    expect(result.patch).not.toBeNull();
    expect(result.patch!).not.toContain('```');
    expect(result.patch!.endsWith('\n')).toBe(true);
  });
});

describe('repairHunkHeaders', () => {
  it('fixes overcounted hunk header (5 claimed, 3 actual)', () => {
    // This is the "corrupt patch at line 8" failure mode from the benchmark.
    const broken = [
      '--- a/src/tasks/task-01.js',
      '+++ b/src/tasks/task-01.js',
      '@@ -1,5 +1,5 @@',
      ' export function solveTask01(value) {',
      '-  return value + 0;',
      '+  return value + 1;',
      ' }',
    ].join('\n') + '\n';

    const repaired = repairHunkHeaders(broken);
    expect(repaired).toContain('@@ -1,3 +1,3 @@');
    expect(repaired).not.toContain('@@ -1,5');
  });

  it('fixes undercounted hunk header (2 claimed, 3 actual)', () => {
    // This is the "patch does not apply" failure mode from the benchmark.
    const broken = [
      '--- a/src/tasks/task-04.js',
      '+++ b/src/tasks/task-04.js',
      '@@ -1,2 +1,2 @@',
      ' export function solveTask04(value) {',
      '-  return value + 3;',
      '+  return value + 4;',
      ' }',
    ].join('\n') + '\n';

    const repaired = repairHunkHeaders(broken);
    expect(repaired).toContain('@@ -1,3 +1,3 @@');
    expect(repaired).not.toContain('@@ -1,2');
  });

  it('preserves already-correct hunk headers', () => {
    const correct = [
      '--- a/src/tasks/task-05.js',
      '+++ b/src/tasks/task-05.js',
      '@@ -1,3 +1,3 @@',
      ' export function solveTask05(value) {',
      '-  return value + 4;',
      '+  return value + 5;',
      ' }',
    ].join('\n') + '\n';

    const repaired = repairHunkHeaders(correct);
    expect(repaired).toContain('@@ -1,3 +1,3 @@');
  });

  it('handles multi-hunk patches', () => {
    const multiHunk = [
      '--- a/src/file.js',
      '+++ b/src/file.js',
      '@@ -1,5 +1,5 @@',          // wrong: claims 5, body has 3
      ' function a() {',
      '-  return 1;',
      '+  return 2;',
      ' }',
      '@@ -10,2 +10,2 @@',        // wrong: claims 2, body has 3
      ' function b() {',
      '-  return 3;',
      '+  return 4;',
      ' }',
    ].join('\n') + '\n';

    const repaired = repairHunkHeaders(multiHunk);
    // Both hunks should be corrected to ,3
    const hunkHeaders = repaired.match(/@@ .+? @@/g) ?? [];
    expect(hunkHeaders).toHaveLength(2);
    expect(hunkHeaders[0]).toBe('@@ -1,3 +1,3 @@');
    expect(hunkHeaders[1]).toBe('@@ -10,3 +10,3 @@');
  });

  it('handles pure additions (no old lines removed)', () => {
    const patch = [
      '--- a/f.js',
      '+++ b/f.js',
      '@@ -1,1 +1,1 @@',           // wrong
      ' line1',
      '+added',
    ].join('\n') + '\n';

    const repaired = repairHunkHeaders(patch);
    expect(repaired).toContain('@@ -1,1 +1,2 @@');
  });

  it('handles pure deletions (no new lines added)', () => {
    const patch = [
      '--- a/f.js',
      '+++ b/f.js',
      '@@ -1,1 +1,1 @@',           // wrong
      ' line1',
      '-removed',
    ].join('\n') + '\n';

    const repaired = repairHunkHeaders(patch);
    expect(repaired).toContain('@@ -1,2 +1,1 @@');
  });

  it('preserves trailing text after @@ in hunk header', () => {
    const patch = [
      '--- a/f.js',
      '+++ b/f.js',
      '@@ -1,5 +1,5 @@ function foo() {',
      '-  return 1;',
      '+  return 2;',
    ].join('\n') + '\n';

    const repaired = repairHunkHeaders(patch);
    expect(repaired).toContain('@@ -1,1 +1,1 @@ function foo() {');
  });

  it('extractUnifiedDiff repairs overcounted headers end-to-end', () => {
    const raw = [
      '--- a/src/tasks/task-10.js',
      '+++ b/src/tasks/task-10.js',
      '@@ -1,5 +1,5 @@',
      ' export function solveTask10(value) {',
      '-  return value + 9;',
      '+  return value + 10;',
      ' }',
    ].join('\n');

    const result = extractUnifiedDiff(raw);
    expect(result.patch).not.toBeNull();
    expect(result.patch).toContain('@@ -1,3 +1,3 @@');
  });

  it('extractUnifiedDiff repairs undercounted headers end-to-end', () => {
    const raw = [
      '--- a/src/tasks/task-09.js',
      '+++ b/src/tasks/task-09.js',
      '@@ -1,2 +1,2 @@',
      ' export function solveTask09(value) {',
      '-  return value + 8;',
      '+  return value + 9;',
      ' }',
    ].join('\n');

    const result = extractUnifiedDiff(raw);
    expect(result.patch).not.toBeNull();
    expect(result.patch).toContain('@@ -1,3 +1,3 @@');
  });
});
