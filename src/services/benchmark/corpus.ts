import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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

export interface LoadedCorpus {
  corpus: TaskCorpus;
  corpusPath: string;
  source: 'project' | 'bundled' | 'custom';
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function resolveBundledDefaultCorpusPath(): string {
  let current = __dirname;

  for (let depth = 0; depth < 10; depth += 1) {
    const candidate = join(current, 'templates', 'benchmark', 'default', 'corpus');
    if (existsSync(join(candidate, 'corpus.json'))) {
      return candidate;
    }

    const parent = dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  throw new Error('Unable to locate bundled default benchmark corpus (templates/benchmark/default/corpus).');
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

  resolveCorpusPath(corpusArg?: string): { corpusPath: string; source: LoadedCorpus['source'] } {
    if (!corpusArg || corpusArg === 'default') {
      const projectDefaultCorpus = resolve(this.basePath, BENCHMARK_DEFAULT_CORPUS_DIR);
      if (existsSync(join(projectDefaultCorpus, 'corpus.json'))) {
        return { corpusPath: projectDefaultCorpus, source: 'project' };
      }

      return {
        corpusPath: resolveBundledDefaultCorpusPath(),
        source: 'bundled',
      };
    }

    return { corpusPath: resolve(this.basePath, corpusArg), source: 'custom' };
  }

  async loadWithContext(corpusArg?: string, categoryFilters?: string[]): Promise<LoadedCorpus> {
    const { corpusPath, source } = this.resolveCorpusPath(corpusArg);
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

    return {
      corpus: TaskCorpusSchema.parse(corpus),
      corpusPath,
      source,
    };
  }

  async load(corpusArg?: string, categoryFilters?: string[]): Promise<TaskCorpus> {
    const loaded = await this.loadWithContext(corpusArg, categoryFilters);
    return loaded.corpus;
  }

  async list(corpusArg?: string, categoryFilters?: string[]): Promise<BenchmarkTask[]> {
    const loaded = await this.loadWithContext(corpusArg, categoryFilters);
    return loaded.corpus.tasks;
  }
}
