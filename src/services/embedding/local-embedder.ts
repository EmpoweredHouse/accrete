/**
 * T011, T013: LocalEmbedder implementation
 *
 * Uses @huggingface/transformers for local ONNX embeddings.
 * Implements singleton pattern to avoid model reload overhead.
 */

import type { EmbeddingService } from './embedding-service.js';
import { VECTOR_DIMENSIONS } from '../../models/decision-node.js';

// Dynamic import for transformers to handle ESM
type Pipeline = Awaited<ReturnType<typeof import('@huggingface/transformers')['pipeline']>>;

/**
 * Local embedding service using Transformers.js
 */
export class LocalEmbedder implements EmbeddingService {
  private static instance: LocalEmbedder | null = null;
  private static pipeline: Pipeline | null = null;
  private static initPromise: Promise<void> | null = null;

  private readonly modelName: string;
  private readonly dimensions: number;

  private constructor(modelName: string = 'Xenova/all-MiniLM-L6-v2') {
    this.modelName = modelName;
    this.dimensions = VECTOR_DIMENSIONS;
  }

  /**
   * Get singleton instance of LocalEmbedder
   */
  static getInstance(modelName?: string): LocalEmbedder {
    if (!LocalEmbedder.instance) {
      LocalEmbedder.instance = new LocalEmbedder(modelName);
    }
    return LocalEmbedder.instance;
  }

  /**
   * Initialize the embedding pipeline (lazy loading)
   */
  private async initializePipeline(): Promise<void> {
    if (LocalEmbedder.pipeline) {
      return;
    }

    if (LocalEmbedder.initPromise) {
      await LocalEmbedder.initPromise;
      return;
    }

    LocalEmbedder.initPromise = (async () => {
      const { pipeline } = await import('@huggingface/transformers');
      LocalEmbedder.pipeline = await pipeline('feature-extraction', this.modelName, {
        dtype: 'fp32',
      });
    })();

    await LocalEmbedder.initPromise;
  }

  /**
   * Generate embedding for a single text input
   */
  async embed(text: string): Promise<number[]> {
    await this.initializePipeline();

    if (!LocalEmbedder.pipeline) {
      throw new Error('Embedding pipeline not initialized');
    }

    const output = await LocalEmbedder.pipeline(text, {
      pooling: 'mean',
      normalize: true,
    });

    // Extract the embedding array from the tensor
    // The feature-extraction pipeline returns a Tensor with a data property
    const embedding = Array.from((output as { data: Float32Array }).data);

    // Return only the first `dimensions` values (in case of padding)
    return embedding.slice(0, this.dimensions);
  }

  /**
   * Generate embeddings for multiple texts (batched)
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    // Process sequentially for now - batch optimization can be added later
    const embeddings: number[][] = [];
    for (const text of texts) {
      const embedding = await this.embed(text);
      embeddings.push(embedding);
    }
    return embeddings;
  }

  /**
   * Get the dimensionality of embeddings
   */
  getDimensions(): number {
    return this.dimensions;
  }

  /**
   * Check if the service is ready (model loaded)
   */
  async isReady(): Promise<boolean> {
    try {
      await this.initializePipeline();
      return LocalEmbedder.pipeline !== null;
    } catch {
      return false;
    }
  }

  /**
   * Get the model name/identifier
   */
  getModelName(): string {
    return this.modelName;
  }

  /**
   * Reset the singleton instance (for testing)
   */
  static reset(): void {
    LocalEmbedder.instance = null;
    LocalEmbedder.pipeline = null;
    LocalEmbedder.initPromise = null;
  }

  /**
   * Best-effort pipeline shutdown for CLI commands that need deterministic teardown.
   */
  static async shutdown(): Promise<void> {
    const currentPipeline = LocalEmbedder.pipeline as
      | { dispose?: () => Promise<void> | void }
      | null;

    if (currentPipeline && typeof currentPipeline.dispose === 'function') {
      try {
        await currentPipeline.dispose();
      } catch {
        // Ignore disposal errors and continue reset
      }
    }

    LocalEmbedder.reset();
  }
}
