/**
 * Tests for index-service
 *
 * T026: Unit tests for Kuzu-based IndexService.
 * Uses mocks for KuzuService, EmbeddingService, DocumentProcessor, and RelationshipExtractor.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IndexService } from '../../../../src/services/index/index-service.js';
import type { EmbeddingService } from '../../../../src/services/embedding/embedding-service.js';
import type { IDocumentProcessor } from '../../../../src/services/index/document-processor.js';
import type { IKuzuService } from '../../../../src/services/graph/kuzu-service.js';
import type { IRelationshipExtractor } from '../../../../src/services/graph/relationship-extractor.js';
import type { DecisionRecord } from '../../../../src/models/decision-record.js';
import type { Relationship } from '../../../../src/models/relationship.js';

// Mock fs/promises
vi.mock('fs/promises', () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn(),
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

import { readFile, writeFile } from 'fs/promises';

const mockReadFile = vi.mocked(readFile);
const mockWriteFile = vi.mocked(writeFile);

// Create mock embedding service
const createMockEmbeddingService = (): EmbeddingService => ({
  embed: vi.fn().mockResolvedValue(new Array(384).fill(0.1)),
  embedBatch: vi.fn().mockResolvedValue([new Array(384).fill(0.1)]),
  getDimensions: vi.fn().mockReturnValue(384),
  isReady: vi.fn().mockResolvedValue(true),
  getModelName: vi.fn().mockReturnValue('mock-model'),
});

// Create mock document processor
const createMockDocumentProcessor = (): IDocumentProcessor => ({
  parse: vi.fn().mockResolvedValue({
    id: 'ADR-001',
    path: '.decisions/adr/001-test.md',
    type: 'adr',
    title: 'Test Decision',
    status: 'accepted',
    date: '2025-01-15',
    authors: ['Test Author'],
    tags: ['test'],
    content: 'Test content',
  } as DecisionRecord),
  discover: vi.fn().mockResolvedValue(['.decisions/adr/001-test.md']),
  hash: vi.fn().mockReturnValue('abc123hash'),
  excerpt: vi.fn().mockReturnValue('Test excerpt'),
});

// Create mock Kuzu service
const createMockKuzuService = (): IKuzuService => ({
  initialize: vi.fn().mockResolvedValue(undefined),
  close: vi.fn().mockResolvedValue(undefined),
  isInitialized: vi.fn().mockReturnValue(true),
  upsertDecision: vi.fn().mockResolvedValue(undefined),
  createRelationship: vi.fn().mockResolvedValue(undefined),
  deleteRelationships: vi.fn().mockResolvedValue(undefined),
  getDecision: vi.fn().mockResolvedValue(null),
  getAllDecisions: vi.fn().mockResolvedValue([]),
  getDecisionCount: vi.fn().mockResolvedValue(0),
  getRelationshipCount: vi.fn().mockResolvedValue(0),
  query: vi.fn().mockResolvedValue([]),
});

// Create mock relationship extractor
const createMockRelationshipExtractor = (): IRelationshipExtractor => ({
  extractFromDecision: vi.fn().mockReturnValue([]),
  extractAll: vi.fn().mockReturnValue([]),
  findDanglingReferences: vi.fn().mockReturnValue([]),
});

describe('IndexService', () => {
  let service: IndexService;
  let mockEmbeddingService: EmbeddingService;
  let mockDocumentProcessor: IDocumentProcessor;
  let mockKuzuService: IKuzuService;
  let mockRelationshipExtractor: IRelationshipExtractor;

  beforeEach(() => {
    vi.clearAllMocks();

    mockEmbeddingService = createMockEmbeddingService();
    mockDocumentProcessor = createMockDocumentProcessor();
    mockKuzuService = createMockKuzuService();
    mockRelationshipExtractor = createMockRelationshipExtractor();

    service = new IndexService(
      '/test/root',
      mockEmbeddingService,
      mockDocumentProcessor,
      mockRelationshipExtractor,
      mockKuzuService
    );
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('initialize', () => {
    it('should initialize Kuzu database', async () => {
      mockReadFile.mockRejectedValue(new Error('ENOENT')); // No state file

      const result = await service.initialize();

      expect(mockKuzuService.initialize).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it('should return document count from state', async () => {
      const stateContent = JSON.stringify({
        version: '1.0.0',
        embeddingModel: 'mock-model',
        lastRebuild: '2025-01-15T00:00:00.000Z',
        lastSync: '2025-01-15T00:00:00.000Z',
        documentCount: 5,
        documents: {},
      });
      mockReadFile.mockResolvedValue(stateContent);

      const result = await service.initialize();

      expect(result.success).toBe(true);
      expect(result.documentCount).toBe(5);
    });

    it('should handle initialization errors gracefully', async () => {
      vi.mocked(mockKuzuService.initialize).mockRejectedValue(new Error('Connection failed'));

      const result = await service.initialize();

      expect(result.success).toBe(false);
      expect(result.documentCount).toBe(0);
    });
  });

  describe('indexDocument', () => {
    beforeEach(() => {
      mockReadFile.mockImplementation(async (path: unknown) => {
        if ((path as string).includes('_state.json')) {
          throw new Error('ENOENT');
        }
        return 'file content';
      });
    });

    it('should create new document in empty index', async () => {
      const result = await service.indexDocument('.decisions/adr/001-test.md');

      expect(result.success).toBe(true);
      expect(result.id).toBe('ADR-001');
      expect(result.action).toBe('created');
    });

    it('should upsert decision in Kuzu', async () => {
      await service.indexDocument('.decisions/adr/001-test.md');

      expect(mockKuzuService.upsertDecision).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'ADR-001',
          type: 'adr',
          title: 'Test Decision',
          status: 'accepted',
        })
      );
    });

    it('should generate embedding for document', async () => {
      await service.indexDocument('.decisions/adr/001-test.md');

      expect(mockEmbeddingService.embed).toHaveBeenCalled();
    });

    it('should skip unchanged documents', async () => {
      // Setup state with existing document having same hash
      const stateContent = JSON.stringify({
        version: '1.0.0',
        embeddingModel: 'mock-model',
        lastRebuild: '2025-01-15T00:00:00.000Z',
        lastSync: '2025-01-15T00:00:00.000Z',
        documentCount: 1,
        documents: {
          '.decisions/adr/001-test.md': {
            id: 'ADR-001',
            contentHash: 'abc123hash', // Same as mock hash
            indexedAt: '2025-01-15T00:00:00.000Z',
          },
        },
      });
      mockReadFile.mockImplementation(async (path: unknown) => {
        if ((path as string).includes('_state.json')) {
          return stateContent;
        }
        return 'file content';
      });

      const result = await service.indexDocument('.decisions/adr/001-test.md');

      expect(result.action).toBe('skipped');
      expect(mockEmbeddingService.embed).not.toHaveBeenCalled();
      expect(mockKuzuService.upsertDecision).not.toHaveBeenCalled();
    });

    it('should update changed documents', async () => {
      // Setup state with existing document having different hash
      const stateContent = JSON.stringify({
        version: '1.0.0',
        embeddingModel: 'mock-model',
        lastRebuild: '2025-01-15T00:00:00.000Z',
        lastSync: '2025-01-15T00:00:00.000Z',
        documentCount: 1,
        documents: {
          '.decisions/adr/001-test.md': {
            id: 'ADR-001',
            contentHash: 'differenthash',
            indexedAt: '2025-01-15T00:00:00.000Z',
          },
        },
      });
      mockReadFile.mockImplementation(async (path: unknown) => {
        if ((path as string).includes('_state.json')) {
          return stateContent;
        }
        return 'file content';
      });

      const result = await service.indexDocument('.decisions/adr/001-test.md');

      expect(result.action).toBe('updated');
      expect(mockKuzuService.upsertDecision).toHaveBeenCalled();
    });

    it('should extract and create relationships', async () => {
      const mockRelationships: Relationship[] = [
        { type: 'REFERENCES', from: 'ADR-001', to: 'ADR-002', source: 'content' },
      ];
      vi.mocked(mockRelationshipExtractor.extractFromDecision).mockReturnValue(mockRelationships);

      await service.indexDocument('.decisions/adr/001-test.md');

      expect(mockRelationshipExtractor.extractFromDecision).toHaveBeenCalled();
      expect(mockKuzuService.deleteRelationships).toHaveBeenCalledWith('ADR-001');
      expect(mockKuzuService.createRelationship).toHaveBeenCalledWith(mockRelationships[0]);
    });

    it('should save state after indexing', async () => {
      await service.indexDocument('.decisions/adr/001-test.md');

      expect(mockWriteFile).toHaveBeenCalled();
    });

    it('should handle parse errors', async () => {
      vi.mocked(mockDocumentProcessor.parse).mockRejectedValue(new Error('Parse error'));

      const result = await service.indexDocument('.decisions/adr/001-test.md');

      expect(result.success).toBe(false);
    });

    it('should handle relationship creation failures gracefully', async () => {
      const mockRelationships: Relationship[] = [
        { type: 'REFERENCES', from: 'ADR-001', to: 'ADR-999', source: 'content' },
      ];
      vi.mocked(mockRelationshipExtractor.extractFromDecision).mockReturnValue(mockRelationships);
      vi.mocked(mockKuzuService.createRelationship).mockRejectedValue(new Error('Target not found'));

      // Should not throw, should succeed despite relationship failure
      const result = await service.indexDocument('.decisions/adr/001-test.md');

      expect(result.success).toBe(true);
    });
  });

  describe('rebuild', () => {
    beforeEach(() => {
      mockReadFile.mockImplementation(async (path: unknown) => {
        if ((path as string).includes('_state.json')) {
          throw new Error('ENOENT');
        }
        return 'mock file content';
      });
    });

    it('should close and reinitialize Kuzu before rebuild', async () => {
      await service.rebuild();

      expect(mockKuzuService.close).toHaveBeenCalled();
      expect(mockKuzuService.initialize).toHaveBeenCalled();
    });

    it('should index all discovered documents', async () => {
      vi.mocked(mockDocumentProcessor.discover).mockResolvedValue([
        '.decisions/adr/001-first.md',
        '.decisions/adr/002-second.md',
        '.decisions/pdr/001-product.md',
      ]);
      vi.mocked(mockDocumentProcessor.parse).mockImplementation(async (path: string) => ({
        id: path.includes('001-first') ? 'ADR-001' : path.includes('002-second') ? 'ADR-002' : 'PDR-001',
        path,
        type: path.includes('pdr') ? 'pdr' : 'adr',
        title: 'Test Decision',
        status: 'accepted',
        date: '2025-01-15',
        authors: [],
        tags: [],
        content: 'Test content',
      }));

      const result = await service.rebuild();

      expect(result.indexed).toBe(3);
      expect(result.success).toBe(true);
      expect(mockKuzuService.upsertDecision).toHaveBeenCalledTimes(3);
    });

    it('should return timing information', async () => {
      const result = await service.rebuild();

      expect(result.duration).toBeGreaterThanOrEqual(0);
    });

    it('should call progress callback', async () => {
      const onProgress = vi.fn();
      vi.mocked(mockDocumentProcessor.discover).mockResolvedValue(['.decisions/adr/001-test.md']);

      await service.rebuild({ onProgress });

      expect(onProgress).toHaveBeenCalledWith(1, 1);
    });

    it('should handle indexing failures', async () => {
      vi.mocked(mockDocumentProcessor.discover).mockResolvedValue(['.decisions/adr/001-test.md']);
      vi.mocked(mockDocumentProcessor.parse).mockRejectedValue(new Error('Parse error'));

      const result = await service.rebuild();

      expect(result.failed).toBe(1);
      expect(result.indexed).toBe(0);
    });

    it('should create relationships in second pass', async () => {
      const mockRecords: DecisionRecord[] = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'Test Decision 1',
          status: 'accepted',
          date: '2025-01-15',
          authors: [],
          tags: [],
          content: 'References [ADR-002](./002-other.md)',
        },
        {
          id: 'ADR-002',
          path: '.decisions/adr/002-other.md',
          type: 'adr',
          title: 'Test Decision 2',
          status: 'accepted',
          date: '2025-01-15',
          authors: [],
          tags: [],
          content: 'Other content',
        },
      ];
      vi.mocked(mockDocumentProcessor.discover).mockResolvedValue([
        '.decisions/adr/001-test.md',
        '.decisions/adr/002-other.md',
      ]);
      vi.mocked(mockDocumentProcessor.parse).mockImplementation(async (path: string) =>
        mockRecords.find(r => r.path === path)!
      );
      vi.mocked(mockRelationshipExtractor.extractAll).mockReturnValue([
        { type: 'REFERENCES', from: 'ADR-001', to: 'ADR-002', source: 'content' },
      ]);

      await service.rebuild();

      expect(mockRelationshipExtractor.extractAll).toHaveBeenCalled();
      expect(mockKuzuService.createRelationship).toHaveBeenCalledWith({
        type: 'REFERENCES',
        from: 'ADR-001',
        to: 'ADR-002',
        source: 'content',
      });
    });
  });

  describe('status', () => {
    it('should return initialized status when Kuzu is ready', async () => {
      vi.mocked(mockKuzuService.isInitialized).mockReturnValue(true);
      vi.mocked(mockKuzuService.getRelationshipCount).mockResolvedValue(5);
      mockReadFile.mockRejectedValue(new Error('ENOENT'));

      const status = await service.status();

      expect(status.initialized).toBe(true);
      expect(status.healthy).toBe(true);
      expect(status.relationshipCount).toBe(5);
    });

    it('should return not initialized when Kuzu is not ready', async () => {
      vi.mocked(mockKuzuService.isInitialized).mockReturnValue(false);
      mockReadFile.mockRejectedValue(new Error('ENOENT'));

      const status = await service.status();

      expect(status.initialized).toBe(false);
    });

    it('should return document count from state', async () => {
      const stateContent = JSON.stringify({
        version: '1.0.0',
        embeddingModel: 'mock-model',
        lastRebuild: '2025-01-15T00:00:00.000Z',
        lastSync: '2025-01-15T10:00:00.000Z',
        documentCount: 10,
        documents: {},
      });
      mockReadFile.mockResolvedValue(stateContent);

      const status = await service.status();

      expect(status.documentCount).toBe(10);
      expect(status.lastSync).toBe('2025-01-15T10:00:00.000Z');
    });

    it('should handle errors gracefully', async () => {
      mockReadFile.mockRejectedValue(new Error('Read error'));
      vi.mocked(mockKuzuService.isInitialized).mockImplementation(() => {
        throw new Error('Kuzu error');
      });

      const status = await service.status();

      expect(status.initialized).toBe(false);
      expect(status.healthy).toBe(false);
    });
  });

  describe('removeDocument', () => {
    it('should return false if document not in index', async () => {
      mockReadFile.mockResolvedValue(
        JSON.stringify({
          version: '1.0.0',
          embeddingModel: 'mock-model',
          lastRebuild: '2025-01-15T00:00:00.000Z',
          lastSync: '2025-01-15T00:00:00.000Z',
          documentCount: 0,
          documents: {},
        })
      );

      const result = await service.removeDocument('.decisions/adr/001-nonexistent.md');

      expect(result).toBe(false);
    });

    it('should delete relationships and update state', async () => {
      mockReadFile.mockResolvedValue(
        JSON.stringify({
          version: '1.0.0',
          embeddingModel: 'mock-model',
          lastRebuild: '2025-01-15T00:00:00.000Z',
          lastSync: '2025-01-15T00:00:00.000Z',
          documentCount: 1,
          documents: {
            '.decisions/adr/001-test.md': {
              id: 'ADR-001',
              contentHash: 'abc123',
              indexedAt: '2025-01-15T00:00:00.000Z',
            },
          },
        })
      );

      const result = await service.removeDocument('.decisions/adr/001-test.md');

      expect(result).toBe(true);
      expect(mockKuzuService.deleteRelationships).toHaveBeenCalledWith('ADR-001');
      expect(mockWriteFile).toHaveBeenCalled();
    });
  });

  describe('getKuzuService', () => {
    it('should return the injected KuzuService', () => {
      const kuzuService = service.getKuzuService();

      expect(kuzuService).toBe(mockKuzuService);
    });
  });

  describe('extractRelationships', () => {
    it('should extract relationships from all discovered decisions', async () => {
      const mockRecords: DecisionRecord[] = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'Test Decision',
          status: 'accepted',
          date: '2025-01-15',
          authors: [],
          tags: [],
          content: 'Test content',
        },
      ];
      vi.mocked(mockDocumentProcessor.discover).mockResolvedValue(['.decisions/adr/001-test.md']);
      vi.mocked(mockDocumentProcessor.parse).mockResolvedValue(mockRecords[0]);
      vi.mocked(mockRelationshipExtractor.extractAll).mockReturnValue([
        { type: 'REFERENCES', from: 'ADR-001', to: 'ADR-002', source: 'content' },
      ]);
      vi.mocked(mockRelationshipExtractor.findDanglingReferences).mockReturnValue([
        { type: 'REFERENCES', from: 'ADR-001', to: 'ADR-002', source: 'content' },
      ]);

      const result = await service.extractRelationships();

      expect(result.relationships).toHaveLength(1);
      expect(result.danglingReferences).toHaveLength(1);
    });
  });

  describe('close', () => {
    it('should close the Kuzu database', async () => {
      await service.close();

      expect(mockKuzuService.close).toHaveBeenCalled();
    });
  });

  describe('sync', () => {
    it('should sync index with filesystem', async () => {
      mockReadFile.mockResolvedValue(
        JSON.stringify({
          version: '1.0.0',
          embeddingModel: 'mock-model',
          lastRebuild: '2025-01-15T00:00:00.000Z',
          lastSync: '2025-01-15T00:00:00.000Z',
          documentCount: 0,
          documents: {},
        })
      );
      vi.mocked(mockDocumentProcessor.discover).mockResolvedValue(['.decisions/adr/001-test.md']);

      const result = await service.sync();

      expect(result.added).toBe(1);
      expect(result.updated).toBe(0);
      expect(result.removed).toBe(0);
      expect(result.unchanged).toBe(0);
    });

    it('should remove documents not on filesystem', async () => {
      mockReadFile.mockResolvedValue(
        JSON.stringify({
          version: '1.0.0',
          embeddingModel: 'mock-model',
          lastRebuild: '2025-01-15T00:00:00.000Z',
          lastSync: '2025-01-15T00:00:00.000Z',
          documentCount: 1,
          documents: {
            '.decisions/adr/001-deleted.md': {
              id: 'ADR-001',
              contentHash: 'abc123',
              indexedAt: '2025-01-15T00:00:00.000Z',
            },
          },
        })
      );
      vi.mocked(mockDocumentProcessor.discover).mockResolvedValue([]);

      const result = await service.sync();

      expect(result.removed).toBe(1);
      expect(mockKuzuService.deleteRelationships).toHaveBeenCalledWith('ADR-001');
    });
  });
});
