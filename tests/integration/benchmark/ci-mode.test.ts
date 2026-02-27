import { describe, expect, it } from 'vitest';
import { ReportGenerator } from '../../../src/services/benchmark/reporter.js';

describe('ci mode output', () => {
  it('formats JSON progress events', () => {
    const reporter = new ReportGenerator();
    const line = reporter.formatProgressEvent({
      event: 'task_start',
      taskId: 'task-001',
      condition: 'vanilla',
      progress: { current: 1, total: 20 },
    }, true);

    const parsed = JSON.parse(line) as { event: string; taskId: string };
    expect(parsed.event).toBe('task_start');
    expect(parsed.taskId).toBe('task-001');
  });
});
