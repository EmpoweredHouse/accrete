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
    return diffText.trim() + '\n';
  }

  const tail = lines.slice(startIdx);
  // Stop at trailing commentary that can appear after the final hunk.
  const stopIdx = tail.findIndex((line, idx) => idx > 0 && line.trim().startsWith('```'));
  const cleaned = (stopIdx >= 0 ? tail.slice(0, stopIdx) : tail).join('\n').trim();
  return cleaned + '\n';
}

const HUNK_HEADER_RE = /^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@(.*)$/;

/**
 * Recompute hunk line-counts from actual hunk body content.
 *
 * LLMs frequently emit incorrect counts in `@@ -X,N +Y,M @@` headers.
 * This walks each hunk and rewrites N/M based on the real number of
 * old-side lines (context + removed) and new-side lines (context + added).
 */
export function repairHunkHeaders(diffText: string): string {
  const lines = diffText.split('\n');
  const output: string[] = [];

  let i = 0;

  // Pass through file headers (--- / +++) and any preamble.
  while (i < lines.length && !HUNK_HEADER_RE.test(lines[i])) {
    output.push(lines[i]);
    i++;
  }

  while (i < lines.length) {
    const headerMatch = lines[i].match(HUNK_HEADER_RE);
    if (!headerMatch) {
      // Stray line outside a hunk — keep it.
      output.push(lines[i]);
      i++;
      continue;
    }

    const startOld = parseInt(headerMatch[1], 10);
    const startNew = parseInt(headerMatch[2], 10);
    const trailing = headerMatch[3];

    // Collect hunk body lines until next hunk header, file header, or end.
    const bodyLines: string[] = [];
    i++;
    while (i < lines.length) {
      const line = lines[i];
      if (HUNK_HEADER_RE.test(line) || line.startsWith('--- a/') || line.startsWith('+++ b/')) {
        break;
      }
      // Only include valid hunk body lines (context, add, remove).
      // Skip blank trailing lines the LLM may have appended.
      if (line.startsWith(' ') || line.startsWith('-') || line.startsWith('+') || line === '') {
        bodyLines.push(line);
      }
      i++;
    }

    // Trim trailing empty lines that are not genuine context.
    while (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] === '') {
      bodyLines.pop();
    }

    // Count old-side and new-side lines.
    let oldCount = 0;
    let newCount = 0;
    for (const bl of bodyLines) {
      if (bl.startsWith('-')) {
        oldCount++;
      } else if (bl.startsWith('+')) {
        newCount++;
      } else {
        // Context line (starts with ' ' or is an empty context line).
        oldCount++;
        newCount++;
      }
    }

    output.push(`@@ -${startOld},${oldCount} +${startNew},${newCount} @@${trailing}`);
    output.push(...bodyLines);
  }

  const joined = output.join('\n');
  return joined.endsWith('\n') ? joined : joined + '\n';
}

export function isUnifiedDiff(value: string): boolean {
  return DIFF_HEADER_RE.test(value);
}

export function extractUnifiedDiff(rawResponse: string): ExtractedPatch {
  const normalized = rawResponse.trim();

  if (isUnifiedDiff(normalized)) {
    return {
      patch: repairHunkHeaders(normalizeDiffBoundary(normalized)),
      rawResponse,
      extractionMethod: 'regex',
    };
  }

  const fenceStripped = stripCodeFence(normalized);
  if (isUnifiedDiff(fenceStripped)) {
    return {
      patch: repairHunkHeaders(normalizeDiffBoundary(fenceStripped)),
      rawResponse,
      extractionMethod: 'fence-strip',
    };
  }

  const diffStart = normalized.indexOf('--- a/');
  if (diffStart >= 0) {
    const candidate = normalizeDiffBoundary(normalized.slice(diffStart));
    if (isUnifiedDiff(candidate)) {
      return {
        patch: repairHunkHeaders(candidate),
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
