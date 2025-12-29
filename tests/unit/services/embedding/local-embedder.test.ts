/**
 * Tests for local-embedder service
 *
 * Uses mocks for @huggingface/transformers.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LocalEmbedder } from '../../../../src/services/embedding/local-embedder.js';
import { VECTOR_DIMENSIONS } from '../../../../src/models/decision-vector.js';

// Mock the @huggingface/transformers module
vi.mock('@huggingface/transformers', () => ({
  pipeline: vi.fn(),
}));

import { pipeline } from '@huggingface/transformers';

const mockPipeline = vi.mocked(pipeline);

describe('LocalEmbedder', () => {
  let mockEmbedding: Float32Array;
  let mockPipelineInstance: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // Reset singleton before each test
    LocalEmbedder.reset();
    vi.clearAllMocks();

    // Create fresh mock embedding for each test
    mockEmbedding = new Float32Array(384).fill(0.1);
    mockPipelineInstance = vi.fn().mockResolvedValue({
      data: mockEmbedding,
    });
    mockPipeline.mockResolvedValue(mockPipelineInstance as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('getInstance', () => {
    it('should return singleton instance', () => {
      const instance1 = LocalEmbedder.getInstance();
      const instance2 = LocalEmbedder.getInstance();

      expect(instance1).toBe(instance2);
    });

    it('should use default model name', () => {
      const instance = LocalEmbedder.getInstance();
      expect(instance.getModelName()).toBe('Xenova/all-MiniLM-L6-v2');
    });

    it('should use custom model name when provided', () => {
      const instance = LocalEmbedder.getInstance('custom/model');
      expect(instance.getModelName()).toBe('custom/model');
    });
  });

  describe('getDimensions', () => {
    it('should return 384 dimensions for MiniLM-L6-v2', () => {
      const embedder = LocalEmbedder.getInstance();
      expect(embedder.getDimensions()).toBe(384);
      expect(embedder.getDimensions()).toBe(VECTOR_DIMENSIONS);
    });
  });

  describe('getModelName', () => {
    it('should return the model name', () => {
      const embedder = LocalEmbedder.getInstance();
      expect(embedder.getModelName()).toBe('Xenova/all-MiniLM-L6-v2');
    });
  });

  describe('embed', () => {
    it('should generate embedding for text', async () => {
      const embedder = LocalEmbedder.getInstance();

      const embedding = await embedder.embed('test text');

      expect(embedding).toHaveLength(384);
      expect(mockPipelineInstance).toHaveBeenCalledWith('test text', {
        pooling: 'mean',
        normalize: true,
      });
    });

    it('should initialize pipeline lazily', async () => {
      const embedder = LocalEmbedder.getInstance();

      await embedder.embed('test');

      expect(mockPipeline).toHaveBeenCalledWith(
        'feature-extraction',
        'Xenova/all-MiniLM-L6-v2',
        { dtype: 'fp32' }
      );
    });

    it('should reuse initialized pipeline', async () => {
      const embedder = LocalEmbedder.getInstance();

      await embedder.embed('test1');
      await embedder.embed('test2');

      // Pipeline should only be created once
      expect(mockPipeline).toHaveBeenCalledTimes(1);
    });

    it('should return array of numbers', async () => {
      const embedder = LocalEmbedder.getInstance();

      const embedding = await embedder.embed('test');

      expect(Array.isArray(embedding)).toBe(true);
      embedding.forEach((val) => {
        expect(typeof val).toBe('number');
      });
    });

    it('should truncate embedding to dimensions if longer', async () => {
      // Mock pipeline returning more dimensions than expected
      const longEmbedding = new Float32Array(500).fill(0.2);
      const longMockPipelineInstance = vi.fn().mockResolvedValue({ data: longEmbedding });
      mockPipeline.mockResolvedValue(longMockPipelineInstance as any);

      const embedder = LocalEmbedder.getInstance();
      const embedding = await embedder.embed('test');

      expect(embedding).toHaveLength(384);
    });

    it('should throw error if pipeline fails to initialize', async () => {
      mockPipeline.mockRejectedValue(new Error('Model not found'));
      const embedder = LocalEmbedder.getInstance();

      await expect(embedder.embed('test')).rejects.toThrow('Model not found');
    });
  });

  describe('embedBatch', () => {
    it('should process multiple texts', async () => {
      const embedder = LocalEmbedder.getInstance();

      const embeddings = await embedder.embedBatch(['text1', 'text2', 'text3']);

      expect(embeddings).toHaveLength(3);
      expect(mockPipelineInstance).toHaveBeenCalledTimes(3);
    });

    it('should return array of arrays', async () => {
      const embedder = LocalEmbedder.getInstance();

      const embeddings = await embedder.embedBatch(['text1', 'text2']);

      expect(Array.isArray(embeddings)).toBe(true);
      embeddings.forEach((emb) => {
        expect(Array.isArray(emb)).toBe(true);
        expect(emb).toHaveLength(384);
      });
    });

    it('should handle empty batch', async () => {
      const embedder = LocalEmbedder.getInstance();

      const embeddings = await embedder.embedBatch([]);

      expect(embeddings).toEqual([]);
    });

    it('should handle single item batch', async () => {
      const embedder = LocalEmbedder.getInstance();

      const embeddings = await embedder.embedBatch(['single']);

      expect(embeddings).toHaveLength(1);
    });
  });

  describe('isReady', () => {
    it('should return true when pipeline initializes successfully', async () => {
      const embedder = LocalEmbedder.getInstance();

      const ready = await embedder.isReady();

      expect(ready).toBe(true);
    });

    it('should return false when pipeline fails to initialize', async () => {
      mockPipeline.mockRejectedValue(new Error('Initialization failed'));
      const embedder = LocalEmbedder.getInstance();

      const ready = await embedder.isReady();

      expect(ready).toBe(false);
    });
  });

  describe('reset', () => {
    it('should clear singleton instance', () => {
      const instance1 = LocalEmbedder.getInstance();
      LocalEmbedder.reset();
      const instance2 = LocalEmbedder.getInstance();

      expect(instance1).not.toBe(instance2);
    });

    it('should allow new model name after reset', () => {
      LocalEmbedder.getInstance('model1');
      LocalEmbedder.reset();
      const instance = LocalEmbedder.getInstance('model2');

      expect(instance.getModelName()).toBe('model2');
    });
  });

  describe('concurrent initialization', () => {
    it('should handle concurrent embed calls without multiple initializations', async () => {
      const embedder = LocalEmbedder.getInstance();

      // Start multiple embeds concurrently
      const promises = [
        embedder.embed('text1'),
        embedder.embed('text2'),
        embedder.embed('text3'),
      ];

      await Promise.all(promises);

      // Pipeline should only be created once despite concurrent calls
      expect(mockPipeline).toHaveBeenCalledTimes(1);
    });
  });
});
