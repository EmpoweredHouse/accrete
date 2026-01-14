/**
 * Tests for KuzuService
 *
 * Uses mocks for Kuzu database to test business logic.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { DecisionNodeInput } from '../../../../src/models/decision-node.js';

// Mock fs/promises
vi.mock('fs/promises', () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
}));

// Shared mock state - will be populated by the mock factory
const mockState = {
  query: vi.fn(),
  prepare: vi.fn(),
  execute: vi.fn(),
  connClose: vi.fn(),
  dbClose: vi.fn(),
};

// Mock kuzu module
vi.mock('kuzu', () => {
  return {
    default: {
      Database: class MockDatabase {
        close() {
          mockState.dbClose();
        }
      },
      Connection: class MockConnection {
        query(cypher: string) {
          return mockState.query(cypher);
        }
        prepare(statement: string) {
          return mockState.prepare(statement);
        }
        execute(preparedStatement: unknown, params?: Record<string, unknown>) {
          return mockState.execute(preparedStatement, params);
        }
        close() {
          mockState.connClose();
        }
      },
    },
  };
});

import { mkdir } from 'fs/promises';
import { KuzuService } from '../../../../src/services/graph/kuzu-service.js';

const mockMkdir = vi.mocked(mkdir);

// Helper to create mock query result
const createMockQueryResult = (rows: unknown[] = []) => ({
  getAll: vi.fn().mockResolvedValue(rows),
  hasNext: vi.fn().mockReturnValue(false),
  getNext: vi.fn().mockReturnValue({}),
  close: vi.fn(),
});

describe('KuzuService', () => {
  let service: KuzuService;

  // Helper to create mock prepared statement
  const createMockPreparedStatement = (success: boolean = true, errorMessage: string = '') => ({
    isSuccess: () => success,
    getErrorMessage: () => errorMessage,
  });

  beforeEach(() => {
    vi.clearAllMocks();

    // Reset mock query to default behavior
    mockState.query.mockResolvedValue(createMockQueryResult());
    mockState.prepare.mockResolvedValue(createMockPreparedStatement());
    mockState.execute.mockResolvedValue(createMockQueryResult());
    mockState.connClose.mockReset();
    mockState.dbClose.mockReset();

    service = new KuzuService('/test/root');
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('initialize', () => {
    it('should create database directory', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('MATCH (d:Decision)') && cypher.includes('LIMIT 1')) {
          throw new Error('Table does not exist');
        }
        if (cypher.includes('MATCH ()-[r:')) {
          throw new Error('Relationship table does not exist');
        }
        return createMockQueryResult();
      });

      await service.initialize();

      expect(mockMkdir).toHaveBeenCalledWith('/test/root/.kuzu', { recursive: true });
    });

    it('should create database and connection', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('MATCH (d:Decision)') && cypher.includes('LIMIT 1')) {
          throw new Error('Table does not exist');
        }
        if (cypher.includes('MATCH ()-[r:')) {
          throw new Error('Relationship table does not exist');
        }
        return createMockQueryResult();
      });

      await service.initialize();

      expect(service.isInitialized()).toBe(true);
    });

    it('should set initialized to true after successful init', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('MATCH (d:Decision)') && cypher.includes('LIMIT 1')) {
          throw new Error('Table does not exist');
        }
        if (cypher.includes('MATCH ()-[r:')) {
          throw new Error('Relationship table does not exist');
        }
        return createMockQueryResult();
      });

      expect(service.isInitialized()).toBe(false);
      await service.initialize();
      expect(service.isInitialized()).toBe(true);
    });

    it('should not reinitialize if already initialized', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('MATCH (d:Decision)') && cypher.includes('LIMIT 1')) {
          throw new Error('Table does not exist');
        }
        if (cypher.includes('MATCH ()-[r:')) {
          throw new Error('Relationship table does not exist');
        }
        return createMockQueryResult();
      });

      await service.initialize();
      const callCount = mockMkdir.mock.calls.length;

      await service.initialize();

      expect(mockMkdir.mock.calls.length).toBe(callCount);
    });

    it('should create Decision node table if not exists', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('MATCH (d:Decision)') && cypher.includes('LIMIT 1')) {
          throw new Error('Table does not exist');
        }
        if (cypher.includes('MATCH ()-[r:')) {
          throw new Error('Relationship table does not exist');
        }
        return createMockQueryResult();
      });

      await service.initialize();

      const calls = mockState.query.mock.calls.map((c) => c[0]);
      expect(calls.some((c: string) => c.includes('CREATE NODE TABLE Decision'))).toBe(true);
    });

    it('should create relationship tables if not exists', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('MATCH (d:Decision)') && cypher.includes('LIMIT 1')) {
          throw new Error('Table does not exist');
        }
        if (cypher.includes('MATCH ()-[r:')) {
          throw new Error('Relationship table does not exist');
        }
        return createMockQueryResult();
      });

      await service.initialize();

      const calls = mockState.query.mock.calls.map((c) => c[0]);
      expect(calls.some((c: string) => c.includes('CREATE REL TABLE SUPERSEDES'))).toBe(true);
      expect(calls.some((c: string) => c.includes('CREATE REL TABLE REFERENCES'))).toBe(true);
      expect(calls.some((c: string) => c.includes('CREATE REL TABLE RELATES_TO'))).toBe(true);
      expect(calls.some((c: string) => c.includes('CREATE REL TABLE ENABLES'))).toBe(true);
    });

    it('should skip table creation if tables already exist', async () => {
      // All tables exist - queries succeed
      mockState.query.mockResolvedValue(createMockQueryResult());

      await service.initialize();

      const calls = mockState.query.mock.calls.map((c) => c[0]);
      expect(calls.some((c: string) => c.includes('CREATE NODE TABLE'))).toBe(false);
      expect(calls.some((c: string) => c.includes('CREATE REL TABLE'))).toBe(false);
    });
  });

  describe('close', () => {
    it('should close connection and database', async () => {
      mockState.query.mockResolvedValue(createMockQueryResult());
      await service.initialize();

      await service.close();

      expect(mockState.connClose).toHaveBeenCalled();
      expect(mockState.dbClose).toHaveBeenCalled();
      expect(service.isInitialized()).toBe(false);
    });

    it('should handle close when not initialized', async () => {
      await expect(service.close()).resolves.not.toThrow();
    });
  });

  describe('upsertDecision', () => {
    const testNode: DecisionNodeInput = {
      id: 'ADR-001',
      type: 'adr',
      title: 'Test Decision',
      status: 'accepted',
      date: '2025-01-15',
      content: 'Test content',
      contentHash: 'abc123',
      vector: new Array(384).fill(0.1),
    };

    it('should throw if not initialized', async () => {
      await expect(service.upsertDecision(testNode)).rejects.toThrow('Database not initialized');
    });

    it('should create new decision if not exists', async () => {
      // Decision doesn't exist - getDecision returns empty
      mockState.execute.mockResolvedValue(createMockQueryResult([]));

      await service.initialize();
      await service.upsertDecision(testNode);

      // Check that prepare was called with CREATE query
      const prepareCalls = mockState.prepare.mock.calls;
      const createCall = prepareCalls.find((c) => c[0].includes('CREATE (d:Decision'));
      expect(createCall).toBeDefined();
    });

    it('should update existing decision', async () => {
      // Decision exists - getDecision returns result
      mockState.execute.mockResolvedValueOnce(createMockQueryResult([
        {
          id: 'ADR-001',
          type: 'adr',
          title: 'Old Title',
          status: 'proposed',
          date: '2025-01-14',
          content: 'Old content',
          contentHash: 'old123',
          vector: null,
          indexedAt: '2025-01-14T00:00:00.000Z',
        },
      ])).mockResolvedValue(createMockQueryResult());

      await service.initialize();
      await service.upsertDecision(testNode);

      // Check that prepare was called with UPDATE query
      const prepareCalls = mockState.prepare.mock.calls;
      const updateCall = prepareCalls.find((c) => c[0].includes('SET d.type'));
      expect(updateCall).toBeDefined();
    });
  });

  describe('createRelationship', () => {
    it('should throw if not initialized', async () => {
      await expect(
        service.createRelationship({
          type: 'REFERENCES',
          from: 'ADR-001',
          to: 'ADR-002',
        })
      ).rejects.toThrow('Database not initialized');
    });

    it('should create relationship without source', async () => {
      await service.initialize();

      await service.createRelationship({
        type: 'SUPERSEDES',
        from: 'ADR-002',
        to: 'ADR-001',
      });

      const prepareCalls = mockState.prepare.mock.calls;
      const relCall = prepareCalls.find((c) => c[0].includes('CREATE (a)-[:SUPERSEDES]->'));
      expect(relCall).toBeDefined();
    });

    it('should create REFERENCES relationship with source', async () => {
      await service.initialize();

      await service.createRelationship({
        type: 'REFERENCES',
        from: 'ADR-001',
        to: 'ADR-002',
        source: 'content',
      });

      const prepareCalls = mockState.prepare.mock.calls;
      const relCall = prepareCalls.find((c) => c[0].includes('CREATE (a)-[:REFERENCES {source:'));
      expect(relCall).toBeDefined();

      // Check that execute was called with correct params
      const executeCalls = mockState.execute.mock.calls;
      const execCall = executeCalls.find((c) => c[1]?.source === 'content');
      expect(execCall).toBeDefined();
    });
  });

  describe('deleteRelationships', () => {
    it('should throw if not initialized', async () => {
      await expect(service.deleteRelationships('ADR-001')).rejects.toThrow(
        'Database not initialized'
      );
    });

    it('should delete both incoming and outgoing relationships', async () => {
      await service.initialize();

      await service.deleteRelationships('ADR-001');

      const prepareCalls = mockState.prepare.mock.calls;
      const outgoingDelete = prepareCalls.find(
        (c) => c[0].includes('MATCH (d:Decision {id:') && c[0].includes('-[r]->()')
      );
      const incomingDelete = prepareCalls.find(
        (c) => c[0].includes('MATCH ()-[r]->') && c[0].includes('Decision {id:')
      );
      expect(outgoingDelete).toBeDefined();
      expect(incomingDelete).toBeDefined();
    });
  });

  describe('getDecision', () => {
    it('should throw if not initialized', async () => {
      await expect(service.getDecision('ADR-001')).rejects.toThrow('Database not initialized');
    });

    it('should return null if decision not found', async () => {
      mockState.execute.mockResolvedValue(createMockQueryResult([]));
      await service.initialize();

      const result = await service.getDecision('ADR-999');

      expect(result).toBeNull();
    });

    it('should return decision if found', async () => {
      const mockDecision = {
        id: 'ADR-001',
        type: 'adr',
        title: 'Test Decision',
        status: 'accepted',
        date: '2025-01-15',
        content: 'Test content',
        contentHash: 'abc123',
        vector: null,
        indexedAt: '2025-01-15T00:00:00.000Z',
      };

      mockState.execute.mockResolvedValue(createMockQueryResult([mockDecision]));

      await service.initialize();
      const result = await service.getDecision('ADR-001');

      expect(result).toEqual(mockDecision);
    });
  });

  describe('getAllDecisions', () => {
    it('should throw if not initialized', async () => {
      await expect(service.getAllDecisions()).rejects.toThrow('Database not initialized');
    });

    it('should return all decisions', async () => {
      const mockDecisions = [
        {
          id: 'ADR-001',
          type: 'adr',
          title: 'Decision 1',
          status: 'accepted',
          date: '2025-01-15',
          content: 'Content 1',
          contentHash: 'hash1',
          vector: null,
          indexedAt: '2025-01-15T00:00:00.000Z',
        },
        {
          id: 'ADR-002',
          type: 'adr',
          title: 'Decision 2',
          status: 'proposed',
          date: '2025-01-16',
          content: 'Content 2',
          contentHash: 'hash2',
          vector: null,
          indexedAt: '2025-01-16T00:00:00.000Z',
        },
      ];

      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('MATCH (d:Decision)') && cypher.includes('ORDER BY d.id')) {
          return createMockQueryResult(mockDecisions);
        }
        return createMockQueryResult();
      });

      await service.initialize();
      const result = await service.getAllDecisions();

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('ADR-001');
      expect(result[1].id).toBe('ADR-002');
    });
  });

  describe('getDecisionCount', () => {
    it('should throw if not initialized', async () => {
      await expect(service.getDecisionCount()).rejects.toThrow('Database not initialized');
    });

    it('should return decision count', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('count(d) AS count')) {
          return createMockQueryResult([{ count: 5 }]);
        }
        return createMockQueryResult();
      });

      await service.initialize();
      const count = await service.getDecisionCount();

      expect(count).toBe(5);
    });

    it('should return 0 for empty database', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('count(d) AS count')) {
          return createMockQueryResult([{ count: 0 }]);
        }
        return createMockQueryResult();
      });

      await service.initialize();
      const count = await service.getDecisionCount();

      expect(count).toBe(0);
    });
  });

  describe('getRelationshipCount', () => {
    it('should throw if not initialized', async () => {
      await expect(service.getRelationshipCount()).rejects.toThrow('Database not initialized');
    });

    it('should return total relationship count', async () => {
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher.includes('MATCH ()-[r:SUPERSEDES]->()')) {
          return createMockQueryResult([{ count: 2 }]);
        }
        if (cypher.includes('MATCH ()-[r:REFERENCES]->()')) {
          return createMockQueryResult([{ count: 5 }]);
        }
        if (cypher.includes('MATCH ()-[r:RELATES_TO]->()')) {
          return createMockQueryResult([{ count: 3 }]);
        }
        if (cypher.includes('MATCH ()-[r:ENABLES]->()')) {
          return createMockQueryResult([{ count: 1 }]);
        }
        return createMockQueryResult();
      });

      await service.initialize();
      const count = await service.getRelationshipCount();

      expect(count).toBe(11); // 2 + 5 + 3 + 1
    });
  });

  describe('query', () => {
    it('should throw if not initialized', async () => {
      await expect(service.query('MATCH (d:Decision) RETURN d')).rejects.toThrow(
        'Database not initialized'
      );
    });

    it('should execute raw Cypher query', async () => {
      const mockResult = [{ id: 'ADR-001', title: 'Test' }];
      mockState.query.mockImplementation(async (cypher: string) => {
        if (cypher === 'MATCH (d:Decision) RETURN d.id AS id, d.title AS title') {
          return createMockQueryResult(mockResult);
        }
        return createMockQueryResult();
      });

      await service.initialize();
      const result = await service.query('MATCH (d:Decision) RETURN d.id AS id, d.title AS title');

      expect(result).toEqual(mockResult);
    });

    it('should pass parameters to query', async () => {
      await service.initialize();

      await service.query('MATCH (d:Decision {id: $id}) RETURN d', { id: 'ADR-001' });

      // Check prepare was called with the query
      expect(mockState.prepare).toHaveBeenCalledWith('MATCH (d:Decision {id: $id}) RETURN d');
      // Check execute was called with params
      expect(mockState.execute).toHaveBeenCalledWith(
        expect.anything(),
        { id: 'ADR-001' }
      );
    });
  });
});
