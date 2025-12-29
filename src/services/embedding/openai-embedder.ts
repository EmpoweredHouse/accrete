/**
 * T012: OpenAIEmbedder implementation
 *
 * Optional API-based embeddings using OpenAI.
 * Requires OPENAI_API_KEY environment variable or explicit configuration.
 */

import type { EmbeddingService } from './embedding-service.js';
import { OPENAI_EMBEDDING_CONFIG } from '../../models/embedding-config.js';

/**
 * OpenAI embedding service
 */
export class OpenAIEmbedder implements EmbeddingService {
  private readonly apiKey: string;
  private readonly modelName: string;
  private readonly dimensions: number;
  private readonly baseUrl: string;

  constructor(
    apiKey?: string,
    modelName: string = OPENAI_EMBEDDING_CONFIG.model,
    dimensions: number = OPENAI_EMBEDDING_CONFIG.dimensions,
  ) {
    this.apiKey = apiKey || process.env.OPENAI_API_KEY || '';
    this.modelName = modelName;
    this.dimensions = dimensions;
    this.baseUrl = 'https://api.openai.com/v1';

    if (!this.apiKey) {
      throw new Error(
        'OpenAI API key is required. Set OPENAI_API_KEY environment variable or pass apiKey to constructor.',
      );
    }
  }

  /**
   * Generate embedding for a single text input
   */
  async embed(text: string): Promise<number[]> {
    const response = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.modelName,
        input: text,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const data = (await response.json()) as {
      data: Array<{ embedding: number[] }>;
    };
    return data.data[0].embedding;
  }

  /**
   * Generate embeddings for multiple texts (batched)
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    const response = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.modelName,
        input: texts,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const data = (await response.json()) as {
      data: Array<{ embedding: number[]; index: number }>;
    };

    // Sort by index to maintain order
    return data.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }

  /**
   * Get the dimensionality of embeddings
   */
  getDimensions(): number {
    return this.dimensions;
  }

  /**
   * Check if the service is ready (API key configured)
   */
  async isReady(): Promise<boolean> {
    return !!this.apiKey;
  }

  /**
   * Get the model name/identifier
   */
  getModelName(): string {
    return this.modelName;
  }
}
