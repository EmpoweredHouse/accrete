import { DEFAULT_PROVIDER_API_ENV, DEFAULT_PROVIDER_MODEL } from './constants.js';

export type BenchmarkModelProvider = 'anthropic' | 'openai';

export const DEFAULT_OPENAI_PROVIDER_MODEL = 'gpt-4o-mini';

function normalizeModel(model: string): string {
  return model.trim().toLowerCase();
}

export function inferProviderFromModel(model: string): BenchmarkModelProvider {
  const normalized = normalizeModel(model);

  if (normalized.startsWith('claude')) {
    return 'anthropic';
  }

  if (normalized.startsWith('gpt') || /^o[134](?:-|$)/.test(normalized)) {
    return 'openai';
  }

  return 'anthropic';
}

export function resolveApiKeyEnvForModel(model: string): string {
  return inferProviderFromModel(model) === 'openai' ? 'OPENAI_API_KEY' : DEFAULT_PROVIDER_API_ENV;
}

export function resolveBenchmarkProviderModel(modelOption?: string): string {
  if (modelOption?.trim()) {
    return modelOption;
  }

  if (process.env[DEFAULT_PROVIDER_API_ENV]) {
    return DEFAULT_PROVIDER_MODEL;
  }

  if (process.env.OPENAI_API_KEY) {
    return DEFAULT_OPENAI_PROVIDER_MODEL;
  }

  return DEFAULT_PROVIDER_MODEL;
}

export function findMissingApiKeyEnv(model: string, apiKeyEnv?: string): string | null {
  const envVar = apiKeyEnv?.trim() || resolveApiKeyEnvForModel(model);
  return process.env[envVar] ? null : envVar;
}
