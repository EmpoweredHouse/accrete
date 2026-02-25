import { execFile } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface WorktreeContext {
  taskId: string;
  basePath: string;
  worktreePath: string;
}

export class WorktreeManager {
  private readonly rootDir: string;

  constructor(private readonly basePath: string) {
    this.rootDir = join(basePath, '.benchmarks', 'worktrees');
  }

  private async runGit(args: string[], cwd: string = this.basePath): Promise<void> {
    await execFileAsync('git', args, { cwd, maxBuffer: 10 * 1024 * 1024 });
  }

  async create(taskId: string, ref: string): Promise<WorktreeContext> {
    await mkdir(this.rootDir, { recursive: true });

    const sanitizedId = taskId.replace(/[^a-zA-Z0-9_-]/g, '-');
    const worktreePath = join(this.rootDir, `${sanitizedId}-${Date.now()}`);

    await this.runGit(['worktree', 'add', '--detach', worktreePath, ref]);

    return {
      taskId,
      basePath: this.basePath,
      worktreePath,
    };
  }

  async reset(context: WorktreeContext): Promise<void> {
    await this.runGit(['reset', '--hard', 'HEAD'], context.worktreePath);
    await this.runGit(['clean', '-fd'], context.worktreePath);
  }

  async cleanup(context: WorktreeContext): Promise<void> {
    try {
      await this.runGit(['worktree', 'remove', '--force', context.worktreePath]);
    } catch {
      // Best effort fallback for stale worktrees.
      await rm(context.worktreePath, { recursive: true, force: true });
    }
  }
}
