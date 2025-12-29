/**
 * T009: EmbeddingConfig interface for embedding provider configuration
 *
 * Configuration for embedding provider selection.
 */

/**
 * Supported embedding providers
 */
export type EmbeddingProvider = 'local' | 'openai';

/**
 * Configuration for embedding service
 */
export interface EmbeddingConfig {
  /** Provider type */
  provider: EmbeddingProvider;

  /** Model identifier */
  model: string;

  /** API key (for openai provider) */
  apiKey?: string;

  /** Vector dimensions (384 for local, 1536 for OpenAI) */
  dimensions: number;
}

/**
 * Default embedding configuration using local model
 */
export const DEFAULT_EMBEDDING_CONFIG: EmbeddingConfig = {
  provider: 'local',
  model: 'Xenova/all-MiniLM-L6-v2',
  dimensions: 384,
};

/**
 * OpenAI embedding configuration template
 */
export const OPENAI_EMBEDDING_CONFIG: Omit<EmbeddingConfig, 'apiKey'> = {
  provider: 'openai',
  model: 'text-embedding-3-small',
  dimensions: 1536,
};
