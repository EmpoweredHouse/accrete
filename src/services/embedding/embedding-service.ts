/**
 * T010: EmbeddingService interface
 *
 * Abstraction for generating text embeddings.
 */

/**
 * Interface for embedding generation services
 */
export interface EmbeddingService {
  /**
   * Generate embedding for a single text input
   * @param text - Input text to embed
   * @returns Embedding vector as number array
   */
  embed(text: string): Promise<number[]>;

  /**
   * Generate embeddings for multiple texts (batched)
   * @param texts - Array of texts to embed
   * @returns Array of embedding vectors
   */
  embedBatch(texts: string[]): Promise<number[][]>;

  /**
   * Get the dimensionality of embeddings
   */
  getDimensions(): number;

  /**
   * Check if the service is ready (model loaded)
   */
  isReady(): Promise<boolean>;

  /**
   * Get the model name/identifier
   */
  getModelName(): string;
}
