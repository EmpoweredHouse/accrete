/**
 * Tests for search-service
 *
 * Uses mocks for IndexService and EmbeddingService.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock LanceDB before any imports that might use it
vi.mock('@lancedb/lancedb', () => ({
  connect: vi.fn(),
}));

// Mock fs/promises to prevent actual filesystem operations
vi.mock('fs/promises', () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn().mockRejectedValue(new Error('ENOENT')),
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

import { SearchService } from '../../../../src/services/search/search-service.js';
import type { IIndexService } from '../../../../src/services/index/index-service.js';
import type { EmbeddingService } from '../../../../src/services/embedding/embedding-service.js';
import { DEFAULT_SEARCH_OPTIONS } from '../../../../src/models/search-result.js';

// Create mock search query builder
const createMockSearchQuery = (results: any[] = []) => ({
  limit: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  toArray: vi.fn().mockResolvedValue(results),
});

// Create mock table
const createMockTable = (searchResults: any[] = []) => {
  const mockQuery = createMockSearchQuery(searchResults);
  return {
    search: vi.fn().mockReturnValue(mockQuery),
    _mockQuery: mockQuery,
  };
};

// Create mock index service
const createMockIndexService = (table: any = null): IIndexService => ({
  initialize: vi.fn().mockResolvedValue({ success: true, documentCount: 0 }),
  indexDocument: vi.fn().mockResolvedValue({ success: true, id: '', action: 'created' }),
  rebuild: vi.fn().mockResolvedValue({ success: true, indexed: 0, failed: 0, duration: 0 }),
  sync: vi.fn().mockResolvedValue({ added: 0, updated: 0, removed: 0, unchanged: 0 }),
  status: vi.fn().mockResolvedValue({ initialized: true, documentCount: 0, lastSync: null, embeddingModel: '', healthy: true }),
  removeDocument: vi.fn().mockResolvedValue(true),
  getTable: vi.fn().mockResolvedValue(table),
});

// Create mock embedding service
const createMockEmbeddingService = (): EmbeddingService => ({
  embed: vi.fn().mockResolvedValue(new Array(384).fill(0.1)),
  embedBatch: vi.fn().mockResolvedValue([new Array(384).fill(0.1)]),
  getDimensions: vi.fn().mockReturnValue(384),
  isReady: vi.fn().mockResolvedValue(true),
  getModelName: vi.fn().mockReturnValue('mock-model'),
});

describe('SearchService', () => {
  let service: SearchService;
  let mockIndexService: IIndexService;
  let mockEmbeddingService: EmbeddingService;
  let mockTable: ReturnType<typeof createMockTable>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockTable = createMockTable();
    mockIndexService = createMockIndexService(mockTable);
    mockEmbeddingService = createMockEmbeddingService();
    service = new SearchService(mockIndexService, mockEmbeddingService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('search', () => {
    it('should return empty array if table is not available', async () => {
      const serviceNoTable = new SearchService(
        createMockIndexService(null),
        mockEmbeddingService
      );

      const results = await serviceNoTable.search('test query');

      expect(results).toEqual([]);
    });

    it('should generate embedding for query', async () => {
      await service.search('test query');

      expect(mockEmbeddingService.embed).toHaveBeenCalledWith('test query');
    });

    it('should search with query embedding', async () => {
      await service.search('test query');

      expect(mockTable.search).toHaveBeenCalled();
      const searchArg = mockTable.search.mock.calls[0][0];
      expect(Array.isArray(searchArg)).toBe(true);
      expect(searchArg.length).toBe(384);
    });

    it('should use default options when not specified', async () => {
      await service.search('test query');

      // Should fetch extra results for filtering
      expect(mockTable._mockQuery.limit).toHaveBeenCalledWith(DEFAULT_SEARCH_OPTIONS.limit * 2);
    });

    it('should use custom limit when specified', async () => {
      await service.search('test query', { limit: 5 });

      expect(mockTable._mockQuery.limit).toHaveBeenCalledWith(10); // 5 * 2
    });

    it('should apply type filter when specified', async () => {
      await service.search('test query', { types: ['adr', 'pdr'] });

      expect(mockTable._mockQuery.where).toHaveBeenCalledWith(
        expect.stringContaining("type = 'adr'")
      );
      expect(mockTable._mockQuery.where).toHaveBeenCalledWith(
        expect.stringContaining("type = 'pdr'")
      );
    });

    it('should apply status filter when specified', async () => {
      await service.search('test query', { statuses: ['accepted', 'proposed'] });

      expect(mockTable._mockQuery.where).toHaveBeenCalledWith(
        expect.stringContaining("status = 'accepted'")
      );
    });

    it('should format and return search results', async () => {
      const searchResults = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'Test Decision',
          status: 'accepted',
          content: 'Test content',
          _distance: 0.4,
        },
      ];
      mockTable = createMockTable(searchResults);
      mockIndexService = createMockIndexService(mockTable);
      service = new SearchService(mockIndexService, mockEmbeddingService);

      const results = await service.search('test query');

      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('ADR-001');
      // Score = 1 - (distance / 2) = 1 - (0.4 / 2) = 0.8
      expect(results[0].score).toBe(0.8);
    });

    it('should filter results by threshold', async () => {
      const searchResults = [
        { id: 'ADR-001', path: '', type: 'adr', title: '', status: '', content: '', _distance: 0.2 }, // score 0.9
        { id: 'ADR-002', path: '', type: 'adr', title: '', status: '', content: '', _distance: 1.6 }, // score 0.2
      ];
      mockTable = createMockTable(searchResults);
      mockIndexService = createMockIndexService(mockTable);
      service = new SearchService(mockIndexService, mockEmbeddingService);

      const results = await service.search('test', { threshold: 0.7 });

      // Only ADR-001 should pass threshold of 0.7 (score 0.9)
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('ADR-001');
    });

    it('should sort results by score descending', async () => {
      const searchResults = [
        { id: 'ADR-001', path: '', type: 'adr', title: '', status: '', content: '', _distance: 0.6 }, // score 0.7
        { id: 'ADR-002', path: '', type: 'adr', title: '', status: '', content: '', _distance: 0.2 }, // score 0.9
      ];
      mockTable = createMockTable(searchResults);
      mockIndexService = createMockIndexService(mockTable);
      service = new SearchService(mockIndexService, mockEmbeddingService);

      const results = await service.search('test', { threshold: 0.5 });

      expect(results[0].id).toBe('ADR-002'); // Higher score first
      expect(results[1].id).toBe('ADR-001');
    });

    it('should limit results to requested count', async () => {
      const searchResults = [
        { id: 'ADR-001', path: '', type: 'adr', title: '', status: '', content: '', _distance: 0.1 },
        { id: 'ADR-002', path: '', type: 'adr', title: '', status: '', content: '', _distance: 0.1 },
        { id: 'ADR-003', path: '', type: 'adr', title: '', status: '', content: '', _distance: 0.1 },
      ];
      mockTable = createMockTable(searchResults);
      mockIndexService = createMockIndexService(mockTable);
      service = new SearchService(mockIndexService, mockEmbeddingService);

      const results = await service.search('test', { limit: 2, threshold: 0 });

      expect(results).toHaveLength(2);
    });
  });

  describe('findRelated', () => {
    it('should call search with the same text', async () => {
      const searchSpy = vi.spyOn(service, 'search');

      await service.findRelated('related text', { limit: 5 });

      expect(searchSpy).toHaveBeenCalledWith('related text', { limit: 5 });
    });

    it('should return empty array if table not available', async () => {
      const serviceNoTable = new SearchService(
        createMockIndexService(null),
        mockEmbeddingService
      );

      const results = await serviceNoTable.findRelated('test text');

      expect(results).toEqual([]);
    });
  });

  describe('findRelatedToDecision', () => {
    it('should return empty array if table not available', async () => {
      const serviceNoTable = new SearchService(
        createMockIndexService(null),
        mockEmbeddingService
      );

      const results = await serviceNoTable.findRelatedToDecision('ADR-001');

      expect(results).toEqual([]);
    });

    it('should return empty array if decision not found', async () => {
      // Empty search result for the decision lookup
      mockTable._mockQuery.toArray.mockResolvedValue([]);

      const results = await service.findRelatedToDecision('ADR-NONEXISTENT');

      expect(results).toEqual([]);
    });

    it('should search using the decision vector', async () => {
      const decisionVector = new Array(384).fill(0.2);
      const decisionResults = [{
        id: 'ADR-001',
        vector: decisionVector,
        content: 'Original decision content',
        title: 'Original Decision',
      }];

      // First call returns the decision, second returns related results
      let callCount = 0;
      mockTable._mockQuery.toArray
        .mockImplementation(() => {
          callCount++;
          if (callCount === 1) return Promise.resolve(decisionResults);
          return Promise.resolve([
            { id: 'ADR-002', path: '', type: 'adr', title: '', status: '', content: '', _distance: 0.2 },
          ]);
        });

      const results = await service.findRelatedToDecision('ADR-001');

      // Should search with the decision's vector
      expect(mockTable.search).toHaveBeenCalledWith(decisionVector);
    });

    it('should exclude self from results', async () => {
      const decisionResults = [{
        id: 'ADR-001',
        vector: new Array(384).fill(0.2),
        content: 'Content',
        title: 'Title',
      }];

      let callCount = 0;
      mockTable._mockQuery.toArray
        .mockImplementation(() => {
          callCount++;
          if (callCount === 1) return Promise.resolve(decisionResults);
          return Promise.resolve([]);
        });

      await service.findRelatedToDecision('ADR-001');

      // Should have a where clause excluding self
      expect(mockTable._mockQuery.where).toHaveBeenCalledWith(
        expect.stringContaining("id != 'ADR-001'")
      );
    });
  });
});
