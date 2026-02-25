import { afterEach, describe, expect, it } from 'vitest';
import {
  findMissingApiKeyEnv,
  inferProviderFromModel,
  resolveApiKeyEnvForModel,
  resolveBenchmarkProviderModel,
} from '../../../src/services/benchmark/provider-selection.js';

const originalAnthropicApiKey = process.env.ANTHROPIC_API_KEY;
const originalOpenAiApiKey = process.env.OPENAI_API_KEY;

function resetApiEnvs(): void {
  if (originalAnthropicApiKey === undefined) {
    delete process.env.ANTHROPIC_API_KEY;
  } else {
    process.env.ANTHROPIC_API_KEY = originalAnthropicApiKey;
  }

  if (originalOpenAiApiKey === undefined) {
    delete process.env.OPENAI_API_KEY;
  } else {
    process.env.OPENAI_API_KEY = originalOpenAiApiKey;
  }
}

describe('benchmark provider selection', () => {
  afterEach(() => {
    resetApiEnvs();
  });

  it('infers anthropic provider for claude models', () => {
    expect(inferProviderFromModel('claude-sonnet-4-5-20250514')).toBe('anthropic');
  });

  it('infers openai provider for gpt and o-series models', () => {
    expect(inferProviderFromModel('gpt-4o-mini')).toBe('openai');
    expect(inferProviderFromModel('o3-mini')).toBe('openai');
  });

  it('resolves expected API env from model family', () => {
    expect(resolveApiKeyEnvForModel('claude-3-7-sonnet-latest')).toBe('ANTHROPIC_API_KEY');
    expect(resolveApiKeyEnvForModel('gpt-4.1')).toBe('OPENAI_API_KEY');
  });

  it('uses explicit provider model when passed', () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;

    expect(resolveBenchmarkProviderModel('gpt-4o-mini')).toBe('gpt-4o-mini');
  });

  it('auto-selects openai model when anthropic key is absent but openai key is present', () => {
    delete process.env.ANTHROPIC_API_KEY;
    process.env.OPENAI_API_KEY = 'test-openai-key';

    expect(resolveBenchmarkProviderModel()).toBe('gpt-4o-mini');
  });

  it('detects missing key from model', () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;

    expect(findMissingApiKeyEnv('claude-sonnet-4-5-20250514')).toBe('ANTHROPIC_API_KEY');
    expect(findMissingApiKeyEnv('gpt-4o-mini')).toBe('OPENAI_API_KEY');
  });
});
