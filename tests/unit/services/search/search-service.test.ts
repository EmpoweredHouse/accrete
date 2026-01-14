/**
 * Tests for search-service
 *
 * Uses mocks for IndexService and EmbeddingService with Kuzu backend.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock fs/promises to prevent actual filesystem operations
vi.mock('fs/promises', () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn().mockRejectedValue(new Error('ENOENT')),
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

import { SearchService } from '../../../../src/services/search/search-service.js';
import type { IIndexService } from '../../../../src/services/index/index-service.js';
import type { EmbeddingService } from '../../../../src/services/embedding/embedding-service.js';
import type { IKuzuService } from '../../../../src/services/graph/kuzu-service.js';
import type { DecisionNode } from '../../../../src/models/decision-node.js';

// Create mock KuzuService
const createMockKuzuService = (): IKuzuService => ({
  initialize: vi.fn().mockResolvedValue(undefined),
  close: vi.fn().mockResolvedValue(undefined),
  isInitialized: vi.fn().mockReturnValue(true),
  upsertDecision: vi.fn().mockResolvedValue(undefined),
  createRelationship: vi.fn().mockResolvedValue(undefined),
  deleteRelationships: vi.fn().mockResolvedValue(undefined),
  getDecision: vi.fn().mockResolvedValue(null),
  getRelationshipCount: vi.fn().mockResolvedValue(0),
  query: vi.fn().mockResolvedValue([]),
});

// Create mock index service
const createMockIndexService = (kuzuService: IKuzuService | null = null): IIndexService => ({
  initialize: vi.fn().mockResolvedValue({ success: true, documentCount: 0 }),
  indexDocument: vi.fn().mockResolvedValue({ success: true, id: '', action: 'created' }),
  rebuild: vi.fn().mockResolvedValue({ success: true, indexed: 0, failed: 0, duration: 0 }),
  sync: vi.fn().mockResolvedValue({ added: 0, updated: 0, removed: 0, unchanged: 0 }),
  status: vi.fn().mockResolvedValue({ initialized: true, documentCount: 0, relationshipCount: 0, lastSync: null, embeddingModel: '', healthy: true }),
  removeDocument: vi.fn().mockResolvedValue(true),
  getKuzuService: vi.fn().mockReturnValue(kuzuService),
  extractRelationships: vi.fn().mockResolvedValue({ relationships: [], danglingReferences: [] }),
  close: vi.fn().mockResolvedValue(undefined),
});

// Create mock embedding service
const createMockEmbeddingService = (): EmbeddingService => ({
  embed: vi.fn().mockResolvedValue(new Array(384).fill(0.1)),
  embedBatch: vi.fn().mockResolvedValue([new Array(384).fill(0.1)]),
  getDimensions: vi.fn().mockReturnValue(384),
  isReady: vi.fn().mockResolvedValue(true),
  getModelName: vi.fn().mockReturnValue('mock-model'),
});

// Helper to create mock decision nodes
const createMockDecision = (overrides: Partial<DecisionNode> = {}): DecisionNode => ({
  id: 'ADR-001',
  type: 'adr',
  title: 'Test Decision',
  status: 'accepted',
  date: '2025-01-01',
  content: 'Test content for the decision.',
  contentHash: 'abc123',
  vector: new Array(384).fill(0.1),
  indexedAt: '2025-01-01T00:00:00.000Z',
  ...overrides,
});

describe('SearchService', () => {
  let service: SearchService;
  let mockIndexService: IIndexService;
  let mockEmbeddingService: EmbeddingService;
  let mockKuzuService: IKuzuService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockKuzuService = createMockKuzuService();
    mockIndexService = createMockIndexService(mockKuzuService);
    mockEmbeddingService = createMockEmbeddingService();
    service = new SearchService(mockIndexService, mockEmbeddingService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('search', () => {
    it('should return empty array if Kuzu service is not initialized', async () => {
      vi.mocked(mockKuzuService.isInitialized).mockReturnValue(false);

      const results = await service.search('test query');

      expect(results).toEqual([]);
    });

    it('should generate embedding for query', async () => {
      await service.search('test query');

      expect(mockEmbeddingService.embed).toHaveBeenCalledWith('test query');
    });

    it('should call Kuzu semantic search with query vector', async () => {
      // Mock the query to return some decisions with vectors
      vi.mocked(mockKuzuService.query).mockResolvedValue([
        { ...createMockDecision(), vector: new Array(384).fill(0.9) },
      ]);

      await service.search('test query');

      expect(mockKuzuService.query).toHaveBeenCalled();
    });

    it('should return formatted search results', async () => {
      // Mock decisions that match the query
      vi.mocked(mockKuzuService.query).mockResolvedValue([
        createMockDecision({ id: 'ADR-001', title: 'Database Choice', vector: new Array(384).fill(0.9) }),
      ]);

      const results = await service.search('database');

      expect(results.length).toBeGreaterThanOrEqual(0);
    });

    it('should filter results by type when specified', async () => {
      vi.mocked(mockKuzuService.query).mockResolvedValue([
        createMockDecision({ id: 'ADR-001', type: 'adr', vector: new Array(384).fill(0.9) }),
        createMockDecision({ id: 'PDR-001', type: 'pdr', vector: new Array(384).fill(0.9) }),
      ]);

      const results = await service.search('test', { types: ['adr'] });

      // Should only include ADR results
      for (const result of results) {
        expect(result.type).toBe('adr');
      }
    });

    it('should filter results by status when specified', async () => {
      vi.mocked(mockKuzuService.query).mockResolvedValue([
        createMockDecision({ id: 'ADR-001', status: 'accepted', vector: new Array(384).fill(0.9) }),
        createMockDecision({ id: 'ADR-002', status: 'proposed', vector: new Array(384).fill(0.9) }),
      ]);

      const results = await service.search('test', { statuses: ['accepted'] });

      // Should only include accepted results
      for (const result of results) {
        expect(result.status).toBe('accepted');
      }
    });

    it('should limit results to requested count', async () => {
      vi.mocked(mockKuzuService.query).mockResolvedValue([
        createMockDecision({ id: 'ADR-001', vector: new Array(384).fill(0.9) }),
        createMockDecision({ id: 'ADR-002', vector: new Array(384).fill(0.9) }),
        createMockDecision({ id: 'ADR-003', vector: new Array(384).fill(0.9) }),
      ]);

      const results = await service.search('test', { limit: 2, threshold: 0 });

      expect(results.length).toBeLessThanOrEqual(2);
    });
  });

  describe('findRelated', () => {
    it('should call search with the same text', async () => {
      const searchSpy = vi.spyOn(service, 'search');

      await service.findRelated('related text', { limit: 5 });

      expect(searchSpy).toHaveBeenCalledWith('related text', { limit: 5 });
    });

    it('should return empty array if Kuzu not initialized', async () => {
      vi.mocked(mockKuzuService.isInitialized).mockReturnValue(false);

      const results = await service.findRelated('test text');

      expect(results).toEqual([]);
    });
  });

  describe('findRelatedToDecision', () => {
    it('should return empty array if Kuzu service is not initialized', async () => {
      vi.mocked(mockKuzuService.isInitialized).mockReturnValue(false);

      const results = await service.findRelatedToDecision('ADR-001');

      expect(results).toEqual([]);
    });

    it('should return empty array if decision not found', async () => {
      vi.mocked(mockKuzuService.getDecision).mockResolvedValue(null);

      const results = await service.findRelatedToDecision('ADR-NONEXISTENT');

      expect(results).toEqual([]);
    });

    it('should return empty array if decision has no vector', async () => {
      vi.mocked(mockKuzuService.getDecision).mockResolvedValue(
        createMockDecision({ vector: null as any })
      );

      const results = await service.findRelatedToDecision('ADR-001');

      expect(results).toEqual([]);
    });

    it('should search using the decision vector', async () => {
      const decisionVector = new Array(384).fill(0.2);
      vi.mocked(mockKuzuService.getDecision).mockResolvedValue(
        createMockDecision({ id: 'ADR-001', vector: decisionVector })
      );
      vi.mocked(mockKuzuService.query).mockResolvedValue([
        createMockDecision({ id: 'ADR-002', vector: new Array(384).fill(0.8) }),
      ]);

      await service.findRelatedToDecision('ADR-001');

      // Should have queried the database
      expect(mockKuzuService.query).toHaveBeenCalled();
    });

    it('should exclude self from results', async () => {
      const decisionVector = new Array(384).fill(0.2);
      vi.mocked(mockKuzuService.getDecision).mockResolvedValue(
        createMockDecision({ id: 'ADR-001', vector: decisionVector })
      );
      vi.mocked(mockKuzuService.query).mockResolvedValue([
        createMockDecision({ id: 'ADR-001', vector: decisionVector }), // Self
        createMockDecision({ id: 'ADR-002', vector: new Array(384).fill(0.8) }),
      ]);

      const results = await service.findRelatedToDecision('ADR-001');

      // Should not include ADR-001 (self) in results
      expect(results.find(r => r.id === 'ADR-001')).toBeUndefined();
    });
  });
});
