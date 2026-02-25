export interface ExtractedPatch {
  patch: string | null;
  rawResponse: string;
  extractionMethod: 'regex' | 'fence-strip' | 'none';
}

const DIFF_HEADER_RE = /^---\s+a\/.+\n\+\+\+\s+b\/.+\n@@/m;

function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith('```')) {
    return trimmed;
  }

  const lines = trimmed.split('\n');
  if (lines.length < 3) {
    return trimmed;
  }

  if (lines[0].startsWith('```')) {
    lines.shift();
  }

  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
  }

  if (lines.length > 0 && lines[lines.length - 1].trim() === '```') {
    lines.pop();
  }

  return lines.join('\n').trim();
}

function normalizeDiffBoundary(diffText: string): string {
  const lines = diffText.split('\n');
  const startIdx = lines.findIndex(line => line.startsWith('--- a/'));
  if (startIdx === -1) {
    return diffText.trim();
  }

  const tail = lines.slice(startIdx);
  // Stop at trailing commentary that can appear after the final hunk.
  const stopIdx = tail.findIndex((line, idx) => idx > 0 && line.trim().startsWith('```'));
  return (stopIdx >= 0 ? tail.slice(0, stopIdx) : tail).join('\n').trim();
}

export function isUnifiedDiff(value: string): boolean {
  return DIFF_HEADER_RE.test(value);
}

export function extractUnifiedDiff(rawResponse: string): ExtractedPatch {
  const normalized = rawResponse.trim();

  if (isUnifiedDiff(normalized)) {
    return {
      patch: normalizeDiffBoundary(normalized),
      rawResponse,
      extractionMethod: 'regex',
    };
  }

  const fenceStripped = stripCodeFence(normalized);
  if (isUnifiedDiff(fenceStripped)) {
    return {
      patch: normalizeDiffBoundary(fenceStripped),
      rawResponse,
      extractionMethod: 'fence-strip',
    };
  }

  const diffStart = normalized.indexOf('--- a/');
  if (diffStart >= 0) {
    const candidate = normalizeDiffBoundary(normalized.slice(diffStart));
    if (isUnifiedDiff(candidate)) {
      return {
        patch: candidate,
        rawResponse,
        extractionMethod: 'regex',
      };
    }
  }

  return {
    patch: null,
    rawResponse,
    extractionMethod: 'none',
  };
}

export function buildSingleFilePatch(
  filePath: string,
  oldContent: string,
  newContent: string,
): string {
  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');

  const hunks = [
    `--- a/${filePath}`,
    `+++ b/${filePath}`,
    `@@ -1,${oldLines.length} +1,${newLines.length} @@`,
    ...oldLines.map(line => `-${line}`),
    ...newLines.map(line => `+${line}`),
  ];

  return hunks.join('\n') + '\n';
}
