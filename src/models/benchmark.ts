import { z } from 'zod';

export const BenchmarkConditionSchema = z.enum(['vanilla', 'accrete']);
export type BenchmarkCondition = z.infer<typeof BenchmarkConditionSchema>;

export const TaskCategorySchema = z.enum(['bug-fix', 'feature', 'refactoring', 'onboarding']);
export type TaskCategory = z.infer<typeof TaskCategorySchema>;

export const IsolationTierSchema = z.enum(['worktree', 'docker']);
export type IsolationTier = z.infer<typeof IsolationTierSchema>;

export const OutputFormatSchema = z.enum(['human', 'json']);
export type OutputFormat = z.infer<typeof OutputFormatSchema>;

export const TestResultFormatSchema = z.enum(['junit', 'json', 'tap']);
export type TestResultFormat = z.infer<typeof TestResultFormatSchema>;

export const TaskResultStatusSchema = z.enum([
  'resolved',
  'failed',
  'regression',
  'no-patch',
  'error',
  'inconclusive',
  'skipped',
]);
export type TaskResultStatus = z.infer<typeof TaskResultStatusSchema>;

export const ProviderConfigSchema = z.object({
  model: z.string().min(1),
  apiKeyEnv: z.string().min(1).optional(),
  maxTokens: z.number().int().positive().default(4096),
  temperature: z.number().min(0).max(2).default(0),
});
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;

export const ThresholdConfigSchema = z.object({
  minAccreteDelta: z.number().optional(),
  minResolveRate: z.number().optional(),
});
export type ThresholdConfig = z.infer<typeof ThresholdConfigSchema>;

export const BenchmarkConfigurationSchema = z.object({
  taskCorpus: z.string().min(1).default('default'),
  categoryFilters: z.array(TaskCategorySchema).default([]),
  provider: ProviderConfigSchema,
  concurrency: z.number().int().min(1).max(10).default(1),
  thresholds: ThresholdConfigSchema.optional(),
  isolation: IsolationTierSchema.default('worktree'),
  outputFormat: OutputFormatSchema.default('human'),
});
export type BenchmarkConfiguration = z.infer<typeof BenchmarkConfigurationSchema>;

export const CodebaseRefSchema = z.object({
  repo: z.string().min(1),
  ref: z.string().min(1),
  setupCommand: z.string().min(1).optional(),
});
export type CodebaseRef = z.infer<typeof CodebaseRefSchema>;

export const BenchmarkTaskSchema = z.object({
  id: z.string().min(1),
  instanceId: z.string().min(1),
  category: TaskCategorySchema,
  title: z.string().min(1),
  issueDescription: z.string().min(1),
  codebaseRef: CodebaseRefSchema,
  testCommand: z.string().min(1),
  testResultFormat: TestResultFormatSchema.default('junit'),
  failToPassTests: z.array(z.string().min(1)).min(1),
  decisionRefs: z.array(z.string().min(1)).default([]),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
});
export type BenchmarkTask = z.infer<typeof BenchmarkTaskSchema>;

export const CorpusMetadataSchema = z.object({
  taskCount: z.number().int().nonnegative(),
  categories: z.record(TaskCategorySchema, z.number().int().nonnegative()).default({
    'bug-fix': 0,
    feature: 0,
    refactoring: 0,
    onboarding: 0,
  }),
  created: z.string().min(1),
  updated: z.string().min(1),
});
export type CorpusMetadata = z.infer<typeof CorpusMetadataSchema>;

export const TaskCorpusSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  version: z.string().min(1),
  tasks: z.array(BenchmarkTaskSchema).min(1),
  metadata: CorpusMetadataSchema,
});
export type TaskCorpus = z.infer<typeof TaskCorpusSchema>;

export const TestResultSchema = z.object({
  testName: z.string().min(1),
  passed: z.boolean(),
  duration: z.number().nonnegative().optional(),
  error: z.string().optional(),
});
export type TestResult = z.infer<typeof TestResultSchema>;

export const TokenUsageSchema = z.object({
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
});
export type TokenUsage = z.infer<typeof TokenUsageSchema>;

export const TaskResultSchema = z.object({
  taskId: z.string().min(1),
  condition: BenchmarkConditionSchema,
  resolved: z.boolean(),
  status: TaskResultStatusSchema,
  patch: z.string().optional(),
  failToPassResults: z.array(TestResultSchema),
  passToPassResults: z.array(TestResultSchema),
  regressionCount: z.number().int().nonnegative(),
  generationTimeMs: z.number().nonnegative(),
  evaluationTimeMs: z.number().nonnegative(),
  tokenUsage: TokenUsageSchema,
  injectedContext: z.array(z.string()).optional(),
  error: z.string().optional(),
});
export type TaskResult = z.infer<typeof TaskResultSchema>;

export const ComparisonDeltaSchema = z.object({
  resolvedImproved: z.boolean(),
  resolvedRegressed: z.boolean(),
  timeDeltaMs: z.number(),
  tokenDelta: z.number(),
});
export type ComparisonDelta = z.infer<typeof ComparisonDeltaSchema>;

export const ComparisonResultSchema = z.object({
  taskId: z.string().min(1),
  taskTitle: z.string().min(1),
  category: TaskCategorySchema,
  vanilla: TaskResultSchema,
  accrete: TaskResultSchema,
  delta: ComparisonDeltaSchema,
});
export type ComparisonResult = z.infer<typeof ComparisonResultSchema>;

export const AggregateMetricsSchema = z.object({
  totalTasks: z.number().int().nonnegative(),
  vanillaResolveRate: z.number().min(0).max(1),
  accreteResolveRate: z.number().min(0).max(1),
  accreteDelta: z.number(),
  vanillaResolved: z.number().int().nonnegative(),
  accreteResolved: z.number().int().nonnegative(),
  inconclusiveTasks: z.number().int().nonnegative(),
  skippedTasks: z.number().int().nonnegative(),
});
export type AggregateMetrics = z.infer<typeof AggregateMetricsSchema>;

export const EnvironmentInfoSchema = z.object({
  nodeVersion: z.string().min(1),
  platform: z.string().min(1),
  accreteVersion: z.string().min(1),
  isolationTier: z.string().min(1),
});
export type EnvironmentInfo = z.infer<typeof EnvironmentInfoSchema>;

export const BenchmarkRunSchema = z.object({
  runId: z.string().min(1),
  timestamp: z.string().min(1),
  duration: z.number().nonnegative(),
  configuration: BenchmarkConfigurationSchema,
  corpusId: z.string().min(1),
  corpusVersion: z.string().min(1),
  results: z.array(ComparisonResultSchema),
  aggregate: AggregateMetricsSchema,
  environment: EnvironmentInfoSchema,
});
export type BenchmarkRun = z.infer<typeof BenchmarkRunSchema>;

export const AnomalyFlagSchema = z.object({
  runId: z.string().min(1),
  metric: z.string().min(1),
  zScore: z.number(),
  direction: z.enum(['high', 'low']),
});
export type AnomalyFlag = z.infer<typeof AnomalyFlagSchema>;

export const TrendDataSchema = z.object({
  direction: z.enum(['improving', 'regressing', 'stable']),
  slope: z.number(),
  dataPoints: z.number().int().nonnegative(),
  anomalies: z.array(AnomalyFlagSchema),
  ewma: z.number(),
});
export type TrendData = z.infer<typeof TrendDataSchema>;

export const TimeSavingsEstimateSchema = z.object({
  hoursPerWeekPerDev: z.number(),
  annualHoursPerTeam: z.number(),
  assumptions: z.array(z.string().min(1)).min(1),
});
export type TimeSavingsEstimate = z.infer<typeof TimeSavingsEstimateSchema>;

export const ReworkEstimateSchema = z.object({
  reductionPercent: z.number(),
  category: z.string().min(1),
  assumptions: z.array(z.string().min(1)).min(1),
});
export type ReworkEstimate = z.infer<typeof ReworkEstimateSchema>;

export const VelocityEstimateSchema = z.object({
  improvementPercent: z.number(),
  contextSwitchReduction: z.string().min(1),
  assumptions: z.array(z.string().min(1)).min(1),
});
export type VelocityEstimate = z.infer<typeof VelocityEstimateSchema>;

export const ROIReportSchema = z.object({
  runId: z.string().min(1),
  generatedAt: z.string().min(1),
  resolveRateImprovement: z.number(),
  timeSavings: TimeSavingsEstimateSchema,
  reworkReduction: ReworkEstimateSchema,
  velocityImprovement: VelocityEstimateSchema,
  trend: TrendDataSchema.optional(),
});
export type ROIReport = z.infer<typeof ROIReportSchema>;

export const DecisionContextSchema = z.object({
  decisions: z.array(z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    content: z.string().min(1),
  })),
  summary: z.string().default(''),
});
export type DecisionContext = z.infer<typeof DecisionContextSchema>;

export interface BenchmarkRunOptions {
  corpus?: string;
  categories?: TaskCategory[];
  provider: ProviderConfig;
  concurrency?: number;
  isolation?: IsolationTier;
  output?: OutputFormat;
  thresholds?: ThresholdConfig;
  onProgress?: (event: BenchmarkProgressEvent) => void;
}

export interface BenchmarkProgressEvent {
  event: 'task_start' | 'task_complete' | 'run_complete';
  taskId?: string;
  condition?: BenchmarkCondition;
  status?: TaskResultStatus;
  progress?: { current: number; total: number; etaMs?: number };
  runId?: string;
  aggregate?: AggregateMetrics;
}

export interface RunThresholdResult {
  passed: boolean;
  reasons: string[];
}

export const BENCHMARK_RESULTS_FILE = '.benchmarks/results.jsonl';
export const BENCHMARK_REPORTS_DIR = '.benchmarks/reports';
export const BENCHMARK_DEFAULT_CORPUS_DIR = '.benchmarks/corpus';
