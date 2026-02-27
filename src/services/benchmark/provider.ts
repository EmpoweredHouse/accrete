import { performance } from 'node:perf_hooks';
import type {
  BenchmarkTask,
  DecisionContext,
  ProviderConfig,
  TokenUsage,
} from '../../models/benchmark.js';
import { DEFAULT_PROVIDER_API_ENV, DEFAULT_RETRY_DELAYS_MS } from './constants.js';
import { buildPromptBundle, type SourceFileMap } from './prompt.js';
import { extractUnifiedDiff } from './patch.js';
import { inferProviderFromModel } from './provider-selection.js';

export interface PatchResult {
  patch: string | null;
  rawResponse: string;
  tokenUsage: TokenUsage;
  durationMs: number;
  error: string | null;
}

type GenerateTextResult = {
  text?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
};

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function shouldRetry(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return message.includes('429') || message.includes('rate limit') || message.includes('5xx');
}

async function importDynamic(specifier: string): Promise<unknown> {
  return import(specifier);
}

async function createModelFactory(provider: 'anthropic' | 'openai'): Promise<(model: string) => unknown> {
  if (provider === 'openai') {
    const openaiModule = await importDynamic('@ai-sdk/openai') as Record<string, unknown>;
    const openai = openaiModule.openai;
    if (typeof openai !== 'function') {
      throw new Error('OpenAI provider is not available. Install @ai-sdk/openai.');
    }
    return (model: string) => (openai as (m: string) => unknown)(model);
  }

  const anthropicModule = await importDynamic('@ai-sdk/anthropic') as Record<string, unknown>;
  const anthropic = anthropicModule.anthropic;
  if (typeof anthropic !== 'function') {
    throw new Error('Anthropic provider is not available. Install @ai-sdk/anthropic.');
  }
  return (model: string) => (anthropic as (m: string) => unknown)(model);
}

export class AIProvider {
  constructor(private readonly config: ProviderConfig) {}

  private async doGenerate(task: BenchmarkTask, context?: DecisionContext, sourceFiles?: SourceFileMap): Promise<PatchResult> {
    const started = performance.now();
    const bundle = buildPromptBundle(task, context, sourceFiles);
    const provider = inferProviderFromModel(this.config.model);

    if (!process.env[this.config.apiKeyEnv ?? DEFAULT_PROVIDER_API_ENV]) {
      return {
        patch: null,
        rawResponse: '',
        tokenUsage: {
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
        },
        durationMs: performance.now() - started,
        error: `Missing API key env var: ${this.config.apiKeyEnv ?? DEFAULT_PROVIDER_API_ENV}`,
      };
    }

    const aiModule = await importDynamic('ai') as Record<string, unknown>;
    const generateText = aiModule.generateText;
    if (typeof generateText !== 'function') {
      throw new Error('Vercel AI SDK is not available. Install ai.');
    }

    const modelFactory = await createModelFactory(provider);
    const response = await (generateText as (input: {
      model: unknown;
      system: string;
      prompt: string;
      temperature: number;
      maxTokens: number;
    }) => Promise<GenerateTextResult>)({
      model: modelFactory(this.config.model),
      system: bundle.system,
      prompt: bundle.user,
      temperature: this.config.temperature,
      maxTokens: this.config.maxTokens,
    });

    const rawText = response.text ?? '';
    const extracted = extractUnifiedDiff(rawText);
    const usage = response.usage ?? {};

    return {
      patch: extracted.patch,
      rawResponse: rawText,
      tokenUsage: {
        promptTokens: usage.promptTokens ?? 0,
        completionTokens: usage.completionTokens ?? 0,
        totalTokens: usage.totalTokens ?? (usage.promptTokens ?? 0) + (usage.completionTokens ?? 0),
      },
      durationMs: performance.now() - started,
      error: null,
    };
  }

  async generatePatch(task: BenchmarkTask, context?: DecisionContext, sourceFiles?: SourceFileMap): Promise<PatchResult> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < DEFAULT_RETRY_DELAYS_MS.length; attempt += 1) {
      try {
        if (DEFAULT_RETRY_DELAYS_MS[attempt] > 0) {
          await sleep(DEFAULT_RETRY_DELAYS_MS[attempt]);
        }

        return await this.doGenerate(task, context, sourceFiles);
      } catch (error) {
        if (!shouldRetry(error)) {
          return {
            patch: null,
            rawResponse: '',
            tokenUsage: {
              promptTokens: 0,
              completionTokens: 0,
              totalTokens: 0,
            },
            durationMs: 0,
            error: error instanceof Error ? error.message : 'Unknown generation error',
          };
        }

        lastError = error instanceof Error ? error : new Error('Unknown generation error');
      }
    }

    return {
      patch: null,
      rawResponse: '',
      tokenUsage: {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      },
      durationMs: 0,
      error: lastError?.message ?? 'Provider unavailable after retries',
    };
  }
}
