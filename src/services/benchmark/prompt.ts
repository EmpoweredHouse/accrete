import type { BenchmarkTask, DecisionContext } from '../../models/benchmark.js';

export interface PromptBundle {
  system: string;
  user: string;
}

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
    '</output-format>',
  ].join('\n');
}

export function buildUserPrompt(task: BenchmarkTask, context?: DecisionContext): string {
  const chunks: string[] = [
    '<issue>',
    task.issueDescription,
    '</issue>',
  ];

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

export function buildPromptBundle(task: BenchmarkTask, context?: DecisionContext): PromptBundle {
  return {
    system: buildSystemPrompt(),
    user: buildUserPrompt(task, context),
  };
}
