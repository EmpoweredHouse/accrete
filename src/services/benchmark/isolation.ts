import { execFile } from 'node:child_process';
import { cp, mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface WorktreeContext {
  taskId: string;
  basePath: string;
  worktreePath: string;
  repoPath: string;
  mode: 'git' | 'snapshot';
}

export class WorktreeManager {
  private readonly rootDir: string;

  constructor(private readonly basePath: string) {
    this.rootDir = join(basePath, '.benchmarks', 'worktrees');
  }

  private async runGit(args: string[], cwd: string = this.basePath): Promise<void> {
    await execFileAsync('git', args, { cwd, maxBuffer: 10 * 1024 * 1024 });
  }

  private async isGitRepository(repoPath: string): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync('git', ['-C', repoPath, 'rev-parse', '--show-toplevel'], {
        maxBuffer: 10 * 1024 * 1024,
      });
      const topLevel = stdout.trim();
      if (!topLevel) {
        return false;
      }

      return resolve(topLevel) === resolve(repoPath);
    } catch {
      return false;
    }
  }

  private async createSnapshot(repoPath: string, worktreePath: string): Promise<void> {
    await cp(repoPath, worktreePath, {
      recursive: true,
      dereference: true,
      force: true,
    });
  }

  async create(taskId: string, ref: string, repoPath: string = this.basePath): Promise<WorktreeContext> {
    await mkdir(this.rootDir, { recursive: true });

    const sanitizedId = taskId.replace(/[^a-zA-Z0-9_-]/g, '-');
    const worktreePath = join(this.rootDir, `${sanitizedId}-${Date.now()}`);
    const gitBacked = await this.isGitRepository(repoPath);
    let mode: WorktreeContext['mode'] = 'snapshot';

    if (gitBacked) {
      try {
        await this.runGit(['-C', repoPath, 'worktree', 'add', '--detach', worktreePath, ref]);
        mode = 'git';
      } catch {
        await this.createSnapshot(repoPath, worktreePath);
      }
    } else {
      await this.createSnapshot(repoPath, worktreePath);
    }

    return {
      taskId,
      basePath: this.basePath,
      worktreePath,
      repoPath,
      mode,
    };
  }

  async reset(context: WorktreeContext): Promise<void> {
    if (context.mode === 'git') {
      await this.runGit(['reset', '--hard', 'HEAD'], context.worktreePath);
      await this.runGit(['clean', '-fd'], context.worktreePath);
      return;
    }

    await rm(context.worktreePath, { recursive: true, force: true });
    await this.createSnapshot(context.repoPath, context.worktreePath);
  }

  async cleanup(context: WorktreeContext): Promise<void> {
    if (context.mode === 'snapshot') {
      await rm(context.worktreePath, { recursive: true, force: true });
      return;
    }

    try {
      await this.runGit(['-C', context.repoPath, 'worktree', 'remove', '--force', context.worktreePath]);
    } catch {
      // Best effort fallback for stale worktrees.
      await rm(context.worktreePath, { recursive: true, force: true });
    }
  }
}
