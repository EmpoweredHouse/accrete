import type { TaskResultStatus } from '../../models/benchmark.js';

export const DEFAULT_PROVIDER_MODEL = 'claude-sonnet-4-5-20250514';
export const DEFAULT_PROVIDER_API_ENV = 'ANTHROPIC_API_KEY';

export const DEFAULT_BENCHMARK_TIMEOUT_MS = 60_000;
export const DEFAULT_RETRY_DELAYS_MS = [0, 1_000, 2_000, 4_000] as const;

export const DEFAULT_CORPUS_ID = 'default';
export const DEFAULT_CORPUS_PATH = '.benchmarks/corpus';

export const INCONCLUSIVE_STATUSES: TaskResultStatus[] = ['inconclusive', 'error'];

export const JUNIT_DEFAULT_FILE = 'junit.xml';

export const BENCHMARK_VERSION = '1.0.0';
