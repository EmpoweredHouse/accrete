/**
 * Tests for index-service
 *
 * Uses mocks for LanceDB and embedding service to test business logic.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IndexService } from '../../../../src/services/index/index-service.js';
import type { EmbeddingService } from '../../../../src/services/embedding/embedding-service.js';
import type { IDocumentProcessor } from '../../../../src/services/index/document-processor.js';

// Mock fs/promises
vi.mock('fs/promises', () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn(),
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

// Mock LanceDB
vi.mock('@lancedb/lancedb', () => ({
  connect: vi.fn(),
}));

import { readFile, writeFile, mkdir } from 'fs/promises';
import { connect } from '@lancedb/lancedb';

const mockReadFile = vi.mocked(readFile);
const mockWriteFile = vi.mocked(writeFile);
const mockConnect = vi.mocked(connect);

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
  }),
  discover: vi.fn().mockResolvedValue(['.decisions/adr/001-test.md']),
  hash: vi.fn().mockReturnValue('abc123hash'),
  excerpt: vi.fn().mockReturnValue('Test excerpt'),
});

// Create mock LanceDB table
const createMockTable = () => ({
  add: vi.fn().mockResolvedValue(undefined),
  delete: vi.fn().mockResolvedValue(undefined),
  search: vi.fn().mockReturnValue({
    limit: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    toArray: vi.fn().mockResolvedValue([]),
  }),
});

// Create mock LanceDB connection
const createMockConnection = () => {
  const mockTable = createMockTable();
  return {
    tableNames: vi.fn().mockResolvedValue([]),
    createTable: vi.fn().mockResolvedValue(mockTable),
    openTable: vi.fn().mockResolvedValue(mockTable),
    dropTable: vi.fn().mockResolvedValue(undefined),
    _mockTable: mockTable,
  };
};

describe('IndexService', () => {
  let service: IndexService;
  let mockEmbeddingService: EmbeddingService;
  let mockDocumentProcessor: IDocumentProcessor;
  let mockConnection: ReturnType<typeof createMockConnection>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockEmbeddingService = createMockEmbeddingService();
    mockDocumentProcessor = createMockDocumentProcessor();
    mockConnection = createMockConnection();
    mockConnect.mockResolvedValue(mockConnection as any);

    service = new IndexService('/test/root', mockEmbeddingService, mockDocumentProcessor);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('initialize', () => {
    it('should connect to LanceDB', async () => {
      mockReadFile.mockRejectedValue(new Error('ENOENT')); // No state file

      const result = await service.initialize();

      expect(mockConnect).toHaveBeenCalledWith('/test/root/.lancedb');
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
      mockConnect.mockRejectedValue(new Error('Connection failed'));

      const result = await service.initialize();

      expect(result.success).toBe(false);
      expect(result.documentCount).toBe(0);
    });

    it('should open existing table if present', async () => {
      mockConnection.tableNames.mockResolvedValue(['decisions']);
      mockReadFile.mockRejectedValue(new Error('ENOENT'));

      await service.initialize();

      expect(mockConnection.openTable).toHaveBeenCalledWith('decisions');
    });
  });

  describe('indexDocument', () => {
    beforeEach(() => {
      mockReadFile.mockImplementation(async (path: any) => {
        if (path.includes('_state.json')) {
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
      mockReadFile.mockImplementation(async (path: any) => {
        if (path.includes('_state.json')) {
          return stateContent;
        }
        return 'file content';
      });

      const result = await service.indexDocument('.decisions/adr/001-test.md');

      expect(result.action).toBe('skipped');
      expect(mockEmbeddingService.embed).not.toHaveBeenCalled();
    });

    it('should update changed documents', async () => {
      mockConnection.tableNames.mockResolvedValue(['decisions']);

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
      mockReadFile.mockImplementation(async (path: any) => {
        if (path.includes('_state.json')) {
          return stateContent;
        }
        return 'file content';
      });

      const result = await service.indexDocument('.decisions/adr/001-test.md');

      expect(result.action).toBe('updated');
      expect(mockConnection._mockTable.delete).toHaveBeenCalled();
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
  });

  describe('rebuild', () => {
    beforeEach(() => {
      // Mock readFile to handle both state file and decision files
      mockReadFile.mockImplementation(async (path: any) => {
        if (path.includes('_state.json')) {
          throw new Error('ENOENT');
        }
        return 'mock file content';
      });
    });

    it('should drop existing table before rebuild', async () => {
      mockConnection.tableNames.mockResolvedValue(['decisions']);

      await service.rebuild();

      expect(mockConnection.dropTable).toHaveBeenCalledWith('decisions');
    });

    it('should index all discovered documents', async () => {
      vi.mocked(mockDocumentProcessor.discover).mockResolvedValue([
        '.decisions/adr/001-first.md',
        '.decisions/adr/002-second.md',
        '.decisions/pdr/001-product.md',
      ]);

      const result = await service.rebuild();

      expect(result.indexed).toBe(3);
      expect(result.success).toBe(true);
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
  });

  describe('status', () => {
    it('should return initialized status when table exists', async () => {
      mockConnection.tableNames.mockResolvedValue(['decisions']);
      mockReadFile.mockRejectedValue(new Error('ENOENT'));

      const status = await service.status();

      expect(status.initialized).toBe(true);
      expect(status.healthy).toBe(true);
    });

    it('should return not initialized when table missing', async () => {
      mockConnection.tableNames.mockResolvedValue([]);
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

    it('should handle connection errors', async () => {
      mockConnect.mockRejectedValue(new Error('Connection failed'));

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

    it('should remove document from state and table', async () => {
      mockConnection.tableNames.mockResolvedValue(['decisions']);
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

      // Initialize to get table reference
      await service.initialize();

      const result = await service.removeDocument('.decisions/adr/001-test.md');

      expect(result).toBe(true);
      expect(mockWriteFile).toHaveBeenCalled();
    });
  });

  describe('getTable', () => {
    it('should return null if table does not exist', async () => {
      mockConnection.tableNames.mockResolvedValue([]);
      mockReadFile.mockRejectedValue(new Error('ENOENT'));

      const table = await service.getTable();

      expect(table).toBeNull();
    });

    it('should return table if it exists', async () => {
      mockConnection.tableNames.mockResolvedValue(['decisions']);
      mockReadFile.mockRejectedValue(new Error('ENOENT'));

      const table = await service.getTable();

      expect(table).not.toBeNull();
      expect(mockConnection.openTable).toHaveBeenCalledWith('decisions');
    });
  });
});
