import type { BenchmarkTask, DecisionContext } from '../../models/benchmark.js';

export interface PromptBundle {
  system: string;
  user: string;
}

export type SourceFileMap = Record<string, string>;

export function buildSystemPrompt(): string {
  return [
    '<role>',
    'You are a software engineer. Your task is to resolve the issue described below',
    'by producing a unified diff patch that can be applied with `git apply`.',
    '</role>',
    '',
    '<output-format>',
    'Respond with ONLY a unified diff. Do not include explanatory text outside',
    'the diff. Use standard unified diff format with --- a/ and +++ b/ headers.',
    'Context lines (lines starting with a space) MUST exactly match the original',
    'file content character-for-character, including comments and trailing whitespace.',
    'Use the provided source files as the ground truth for the original content.',
    'Ensure the patch ends with a newline character.',
    '</output-format>',
  ].join('\n');
}

export function buildUserPrompt(task: BenchmarkTask, context?: DecisionContext, sourceFiles?: SourceFileMap): string {
  const chunks: string[] = [
    '<issue>',
    task.issueDescription,
    '</issue>',
  ];

  if (sourceFiles && Object.keys(sourceFiles).length > 0) {
    chunks.push('');
    chunks.push('<source-files>');
    for (const [filePath, content] of Object.entries(sourceFiles)) {
      chunks.push(`<file path="${filePath}">`);
      chunks.push(content);
      chunks.push('</file>');
    }
    chunks.push('</source-files>');
  }

  if (context && context.decisions.length > 0) {
    chunks.push('');
    chunks.push('<decision-context>');
    chunks.push(context.summary || '');
    chunks.push('');
    chunks.push('Relevant decisions:');
    for (const decision of context.decisions) {
      chunks.push(`<decision id="${decision.id}" title="${decision.title}">`);
      chunks.push(decision.content);
      chunks.push('</decision>');
    }
    chunks.push('</decision-context>');
  }

  return chunks.join('\n').trim();
}

export function buildPromptBundle(task: BenchmarkTask, context?: DecisionContext, sourceFiles?: SourceFileMap): PromptBundle {
  return {
    system: buildSystemPrompt(),
    user: buildUserPrompt(task, context, sourceFiles),
  };
}
