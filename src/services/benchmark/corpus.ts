import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  BENCHMARK_DEFAULT_CORPUS_DIR,
  BenchmarkTaskSchema,
  TaskCategorySchema,
  TaskCorpusSchema,
  type BenchmarkTask,
  type TaskCategory,
  type TaskCorpus,
} from '../../models/benchmark.js';

interface CorpusManifest {
  id: string;
  name: string;
  description?: string;
  version: string;
}

function normalizeCategories(filters?: string[]): TaskCategory[] {
  if (!filters || filters.length === 0) {
    return [];
  }

  const values = filters
    .flatMap(item => item.split(','))
    .map(item => item.trim())
    .filter(Boolean);

  const parsed = values
    .map(value => TaskCategorySchema.safeParse(value))
    .filter(result => result.success)
    .map(result => result.data);

  return [...new Set(parsed)];
}

function deriveMetadata(tasks: BenchmarkTask[]): TaskCorpus['metadata'] {
  const categories: Record<TaskCategory, number> = {
    'bug-fix': 0,
    feature: 0,
    refactoring: 0,
    onboarding: 0,
  };

  for (const task of tasks) {
    categories[task.category] += 1;
  }

  const now = new Date().toISOString();
  return {
    taskCount: tasks.length,
    categories,
    created: now,
    updated: now,
  };
}

export class CorpusLoader {
  constructor(private readonly basePath: string) {}

  resolveCorpusPath(corpusArg?: string): string {
    if (!corpusArg || corpusArg === 'default') {
      return resolve(this.basePath, BENCHMARK_DEFAULT_CORPUS_DIR);
    }

    return resolve(this.basePath, corpusArg);
  }

  async load(corpusArg?: string, categoryFilters?: string[]): Promise<TaskCorpus> {
    const corpusPath = this.resolveCorpusPath(corpusArg);
    const manifestPath = join(corpusPath, 'corpus.json');
    const tasksDir = join(corpusPath, 'tasks');

    const manifestRaw = await readFile(manifestPath, 'utf8');
    const manifest = JSON.parse(manifestRaw) as CorpusManifest;

    const files = (await readdir(tasksDir))
      .filter(name => name.endsWith('.json'))
      .sort();

    const tasks: BenchmarkTask[] = [];
    for (const fileName of files) {
      const raw = await readFile(join(tasksDir, fileName), 'utf8');
      const task = BenchmarkTaskSchema.parse(JSON.parse(raw));
      tasks.push(task);
    }

    const normalizedFilters = normalizeCategories(categoryFilters);
    const filteredTasks = normalizedFilters.length === 0
      ? tasks
      : tasks.filter(task => normalizedFilters.includes(task.category));

    const corpus: TaskCorpus = {
      id: manifest.id,
      name: manifest.name,
      description: manifest.description,
      version: manifest.version,
      tasks: filteredTasks,
      metadata: deriveMetadata(filteredTasks),
    };

    return TaskCorpusSchema.parse(corpus);
  }

  async list(corpusArg?: string, categoryFilters?: string[]): Promise<BenchmarkTask[]> {
    const corpus = await this.load(corpusArg, categoryFilters);
    return corpus.tasks;
  }
}
