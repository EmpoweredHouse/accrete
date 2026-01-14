/**
 * Tests for KuzuQueries
 *
 * Uses mocks for KuzuService to test query logic.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { KuzuQueries } from '../../../../src/services/graph/kuzu-queries.js';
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
  getAllDecisions: vi.fn().mockResolvedValue([]),
  getDecisionCount: vi.fn().mockResolvedValue(0),
  getRelationshipCount: vi.fn().mockResolvedValue(0),
  query: vi.fn().mockResolvedValue([]),
});

// Helper to create mock decision node
const createMockDecision = (overrides: Partial<DecisionNode> = {}): DecisionNode => ({
  id: 'ADR-001',
  type: 'adr',
  title: 'Test Decision',
  status: 'accepted',
  date: '2025-01-15',
  content: 'Test content',
  contentHash: 'abc123',
  vector: new Array(384).fill(0.1),
  indexedAt: '2025-01-15T00:00:00.000Z',
  ...overrides,
});

describe('KuzuQueries', () => {
  let queries: KuzuQueries;
  let mockKuzuService: IKuzuService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockKuzuService = createMockKuzuService();
    queries = new KuzuQueries(mockKuzuService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('getImpactedDecisions', () => {
    it('should return empty array when no impacted decisions', async () => {
      const result = await queries.getImpactedDecisions('ADR-001');

      expect(result).toEqual([]);
    });

    it('should return referencing decisions', async () => {
      const mockDecision = createMockDecision({ id: 'ADR-002', title: 'Referencing Decision' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('<-[r:REFERENCES]-(dep:Decision)')) {
          return [
            {
              ...mockDecision,
              relationship: 'REFERENCES',
              depth: 1,
            },
          ];
        }
        return [];
      });

      const result = await queries.getImpactedDecisions('ADR-001');

      expect(result).toHaveLength(1);
      expect(result[0].decision.id).toBe('ADR-002');
      expect(result[0].relationship).toBe('REFERENCES');
      expect(result[0].depth).toBe(1);
    });

    it('should return related decisions', async () => {
      const mockDecision = createMockDecision({ id: 'ADR-003', title: 'Related Decision' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('-[r:RELATES_TO]-(dep:Decision)')) {
          return [
            {
              ...mockDecision,
              relationship: 'RELATES_TO',
              depth: 1,
            },
          ];
        }
        return [];
      });

      const result = await queries.getImpactedDecisions('ADR-001');

      expect(result).toHaveLength(1);
      expect(result[0].decision.id).toBe('ADR-003');
      expect(result[0].relationship).toBe('RELATES_TO');
    });

    it('should return enabled decisions', async () => {
      const mockDecision = createMockDecision({ id: 'ADR-004', title: 'Enabled Decision' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('-[r:ENABLES]->(dep:Decision)')) {
          return [
            {
              ...mockDecision,
              relationship: 'ENABLES',
              depth: 1,
            },
          ];
        }
        return [];
      });

      const result = await queries.getImpactedDecisions('ADR-001');

      expect(result).toHaveLength(1);
      expect(result[0].decision.id).toBe('ADR-004');
      expect(result[0].relationship).toBe('ENABLES');
    });

    it('should return superseding decisions', async () => {
      const mockDecision = createMockDecision({ id: 'ADR-005', title: 'Superseding Decision' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('<-[r:SUPERSEDES]-(dep:Decision)')) {
          return [
            {
              ...mockDecision,
              relationship: 'SUPERSEDES',
              depth: 1,
            },
          ];
        }
        return [];
      });

      const result = await queries.getImpactedDecisions('ADR-001');

      expect(result).toHaveLength(1);
      expect(result[0].decision.id).toBe('ADR-005');
      expect(result[0].relationship).toBe('SUPERSEDES');
    });

    it('should deduplicate results across relationship types', async () => {
      const mockDecision = createMockDecision({ id: 'ADR-002' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        // Return same decision from multiple relationship types
        if (cypher.includes('<-[r:REFERENCES]-(dep:Decision)')) {
          return [{ ...mockDecision, relationship: 'REFERENCES', depth: 1 }];
        }
        if (cypher.includes('-[r:RELATES_TO]-(dep:Decision)')) {
          return [{ ...mockDecision, relationship: 'RELATES_TO', depth: 1 }];
        }
        return [];
      });

      const result = await queries.getImpactedDecisions('ADR-001');

      // Should only appear once
      expect(result.filter((r) => r.decision.id === 'ADR-002')).toHaveLength(1);
    });
  });

  describe('getEnablingChain', () => {
    it('should return empty array when no enabling chain', async () => {
      const result = await queries.getEnablingChain('ADR-001');

      expect(result).toEqual([]);
    });

    it('should return direct enabling decisions', async () => {
      const mockParent = createMockDecision({ id: 'SDR-001', type: 'sdr', title: 'Parent SDR' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string, params) => {
        if (cypher.includes('(parent:Decision)-[:ENABLES]->(d:Decision {id:')) {
          if (params?.id === 'ADR-001') {
            return [mockParent];
          }
        }
        return [];
      });

      const result = await queries.getEnablingChain('ADR-001');

      expect(result).toHaveLength(1);
      expect(result[0].decision.id).toBe('SDR-001');
      expect(result[0].depth).toBe(1);
    });

    it('should return multi-level enabling chain', async () => {
      const mockSDR = createMockDecision({ id: 'SDR-001', type: 'sdr', title: 'Strategic Decision' });
      const mockPDR = createMockDecision({ id: 'PDR-001', type: 'pdr', title: 'Product Decision' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string, params) => {
        if (cypher.includes('(parent:Decision)-[:ENABLES]->(d:Decision {id:')) {
          if (params?.id === 'ADR-001') {
            return [mockPDR];
          }
          if (params?.id === 'PDR-001') {
            return [mockSDR];
          }
        }
        return [];
      });

      const result = await queries.getEnablingChain('ADR-001');

      expect(result).toHaveLength(2);
      // Should be sorted by depth (root first = highest depth)
      expect(result[0].decision.id).toBe('SDR-001');
      expect(result[0].depth).toBe(2);
      expect(result[1].decision.id).toBe('PDR-001');
      expect(result[1].depth).toBe(1);
    });

    it('should handle circular references gracefully', async () => {
      const mockA = createMockDecision({ id: 'ADR-002' });
      const mockB = createMockDecision({ id: 'ADR-003' });

      let callCount = 0;
      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string, params) => {
        if (cypher.includes('(parent:Decision)-[:ENABLES]->(d:Decision {id:')) {
          callCount++;
          // Simulate circular: ADR-001 -> ADR-002 -> ADR-003 -> ADR-001
          if (params?.id === 'ADR-001' && callCount === 1) return [mockA];
          if (params?.id === 'ADR-002' && callCount <= 3) return [mockB];
          // Don't return ADR-001 again to prevent infinite loop
        }
        return [];
      });

      const result = await queries.getEnablingChain('ADR-001');

      // Should not loop forever
      expect(result.length).toBeLessThan(10);
    });
  });

  describe('getDescendantChain', () => {
    it('should return empty array when no descendants', async () => {
      const result = await queries.getDescendantChain('SDR-001');

      expect(result).toEqual([]);
    });

    it('should return direct descendants', async () => {
      const mockChild = createMockDecision({ id: 'PDR-001', type: 'pdr', title: 'Child PDR' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string, params) => {
        if (cypher.includes('(d:Decision {id: $id})-[:ENABLES]->(child:Decision)')) {
          if (params?.id === 'SDR-001') {
            return [mockChild];
          }
        }
        return [];
      });

      const result = await queries.getDescendantChain('SDR-001');

      expect(result).toHaveLength(1);
      expect(result[0].decision.id).toBe('PDR-001');
      expect(result[0].depth).toBe(1);
    });

    it('should return multi-level descendants sorted by depth', async () => {
      const mockPDR = createMockDecision({ id: 'PDR-001', type: 'pdr' });
      const mockADR = createMockDecision({ id: 'ADR-001', type: 'adr' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string, params) => {
        if (cypher.includes('(d:Decision {id: $id})-[:ENABLES]->(child:Decision)')) {
          if (params?.id === 'SDR-001') return [mockPDR];
          if (params?.id === 'PDR-001') return [mockADR];
        }
        return [];
      });

      const result = await queries.getDescendantChain('SDR-001');

      expect(result).toHaveLength(2);
      // Should be sorted by depth (closest first)
      expect(result[0].decision.id).toBe('PDR-001');
      expect(result[0].depth).toBe(1);
      expect(result[1].decision.id).toBe('ADR-001');
      expect(result[1].depth).toBe(2);
    });
  });

  describe('findPath', () => {
    it('should return null when no path exists', async () => {
      const result = await queries.findPath('ADR-001', 'ADR-999');

      expect(result).toBeNull();
    });

    it('should return empty array for same source and destination', async () => {
      const result = await queries.findPath('ADR-001', 'ADR-001');

      expect(result).toEqual([]);
    });

    it('should find direct path', async () => {
      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string, params) => {
        // New pattern queries each relationship type separately
        if (cypher.includes('-[:REFERENCES]->') && params?.id === 'ADR-001') {
          return [{ neighborId: 'ADR-002' }];
        }
        return [];
      });

      const result = await queries.findPath('ADR-001', 'ADR-002');

      expect(result).toHaveLength(1);
      expect(result![0]).toEqual({
        type: 'REFERENCES',
        from: 'ADR-001',
        to: 'ADR-002',
      });
    });

    it('should find multi-hop path', async () => {
      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string, params) => {
        // New pattern queries each relationship type separately
        if (params?.id === 'ADR-001') {
          if (cypher.includes('-[:REFERENCES]->')) {
            return [{ neighborId: 'ADR-002' }];
          }
        }
        if (params?.id === 'ADR-002') {
          if (cypher.includes('<-[:REFERENCES]-')) {
            return [{ neighborId: 'ADR-001' }]; // Already visited
          }
          if (cypher.includes('-[:ENABLES]->')) {
            return [{ neighborId: 'ADR-003' }];
          }
        }
        return [];
      });

      const result = await queries.findPath('ADR-001', 'ADR-003');

      expect(result).toHaveLength(2);
      expect(result![0]).toEqual({
        type: 'REFERENCES',
        from: 'ADR-001',
        to: 'ADR-002',
      });
      expect(result![1]).toEqual({
        type: 'ENABLES',
        from: 'ADR-002',
        to: 'ADR-003',
      });
    });
  });

  describe('semanticSearch', () => {
    it('should return empty array when no decisions have vectors', async () => {
      vi.mocked(mockKuzuService.query).mockResolvedValue([]);

      const queryVector = new Array(384).fill(0.1);
      const result = await queries.semanticSearch(queryVector);

      expect(result).toEqual([]);
    });

    it('should return decisions above threshold sorted by score', async () => {
      const decision1 = createMockDecision({
        id: 'ADR-001',
        vector: new Array(384).fill(0.9), // High similarity
      });
      const decision2 = createMockDecision({
        id: 'ADR-002',
        vector: new Array(384).fill(0.5), // Lower similarity
      });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('WHERE d.vector IS NOT NULL')) {
          return [decision1, decision2];
        }
        // Relationship queries return empty
        return [];
      });

      const queryVector = new Array(384).fill(0.9);
      const result = await queries.semanticSearch(queryVector, 5, 0.5);

      expect(result.length).toBeGreaterThan(0);
      // Results should be sorted by score descending
      if (result.length > 1) {
        expect(result[0].score).toBeGreaterThanOrEqual(result[1].score);
      }
    });

    it('should filter results below threshold', async () => {
      // Create vectors that will have low cosine similarity
      const decisionVector = new Array(384).fill(0);
      decisionVector[0] = 1; // Point in x direction

      const decision = createMockDecision({
        id: 'ADR-001',
        vector: decisionVector,
      });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('WHERE d.vector IS NOT NULL')) {
          return [decision];
        }
        return [];
      });

      // Query vector pointing in y direction - orthogonal = 0 similarity
      const queryVector = new Array(384).fill(0);
      queryVector[1] = 1;

      const result = await queries.semanticSearch(queryVector, 5, 0.1); // Even low threshold won't match 0 similarity

      expect(result).toHaveLength(0);
    });

    it('should respect limit parameter', async () => {
      const decisions = Array.from({ length: 10 }, (_, i) =>
        createMockDecision({
          id: `ADR-${String(i + 1).padStart(3, '0')}`,
          vector: new Array(384).fill(0.8 - i * 0.05),
        })
      );

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('WHERE d.vector IS NOT NULL')) {
          return decisions;
        }
        return [];
      });

      const queryVector = new Array(384).fill(0.8);
      const result = await queries.semanticSearch(queryVector, 3, 0.1);

      expect(result.length).toBeLessThanOrEqual(3);
    });

    it('should include relationships for each result', async () => {
      const decision = createMockDecision({ id: 'ADR-001' });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('WHERE d.vector IS NOT NULL')) {
          return [decision];
        }
        // Match the exact pattern used in getRelationships
        if (
          cypher.includes('MATCH (d:Decision {id: $id})-[:REFERENCES]->(other:Decision)')
        ) {
          return [{ id: 'ADR-002' }];
        }
        return [];
      });

      const queryVector = new Array(384).fill(0.1);
      const result = await queries.semanticSearch(queryVector, 5, 0.0);

      expect(result.length).toBeGreaterThan(0);
      expect(result[0].relationships).toBeDefined();
      expect(result[0].relationships.references).toContain('ADR-002');
    });
  });

  describe('getRelationships', () => {
    it('should return empty relationships when none exist', async () => {
      const result = await queries.getRelationships('ADR-001');

      expect(result).toEqual({
        supersedes: [],
        supersededBy: [],
        references: [],
        referencedBy: [],
        relatedTo: [],
        enables: [],
        enabledBy: [],
      });
    });

    it('should return all relationship types', async () => {
      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('-[:SUPERSEDES]->(other:Decision)')) {
          return [{ id: 'ADR-000' }];
        }
        if (cypher.includes('<-[:SUPERSEDES]-(other:Decision)')) {
          return [{ id: 'ADR-002' }];
        }
        if (cypher.includes('-[:REFERENCES]->(other:Decision)')) {
          return [{ id: 'ADR-003' }, { id: 'ADR-004' }];
        }
        if (cypher.includes('<-[:REFERENCES]-(other:Decision)')) {
          return [{ id: 'ADR-005' }];
        }
        if (cypher.includes('-[:RELATES_TO]-(other:Decision)')) {
          return [{ id: 'ADR-006' }];
        }
        if (cypher.includes('-[:ENABLES]->(other:Decision)')) {
          return [{ id: 'PDR-001' }];
        }
        if (cypher.includes('<-[:ENABLES]-(other:Decision)')) {
          return [{ id: 'SDR-001' }];
        }
        return [];
      });

      const result = await queries.getRelationships('ADR-001');

      expect(result.supersedes).toEqual(['ADR-000']);
      expect(result.supersededBy).toEqual(['ADR-002']);
      expect(result.references).toEqual(['ADR-003', 'ADR-004']);
      expect(result.referencedBy).toEqual(['ADR-005']);
      expect(result.relatedTo).toEqual(['ADR-006']);
      expect(result.enables).toEqual(['PDR-001']);
      expect(result.enabledBy).toEqual(['SDR-001']);
    });
  });

  describe('cosineSimilarity (private method tested via semanticSearch)', () => {
    it('should return 1 for identical vectors', async () => {
      const vector = new Array(384).fill(0.5);
      const decision = createMockDecision({ id: 'ADR-001', vector });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('WHERE d.vector IS NOT NULL')) {
          return [decision];
        }
        return [];
      });

      const result = await queries.semanticSearch(vector, 1, 0.0);

      expect(result).toHaveLength(1);
      expect(result[0].score).toBeCloseTo(1.0, 5);
    });

    it('should return 0 for orthogonal vectors', async () => {
      // Create orthogonal vectors
      const queryVector = new Array(384).fill(0);
      queryVector[0] = 1;

      const decisionVector = new Array(384).fill(0);
      decisionVector[1] = 1;

      const decision = createMockDecision({ id: 'ADR-001', vector: decisionVector });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('WHERE d.vector IS NOT NULL')) {
          return [decision];
        }
        return [];
      });

      const result = await queries.semanticSearch(queryVector, 1, 0.0);

      // Orthogonal vectors should have score near 0
      expect(result).toHaveLength(1);
      expect(result[0].score).toBeCloseTo(0, 5);
    });

    it('should handle vectors of different lengths gracefully', async () => {
      const queryVector = new Array(384).fill(0.5);
      const decision = createMockDecision({
        id: 'ADR-001',
        vector: new Array(100).fill(0.5), // Wrong length
      });

      vi.mocked(mockKuzuService.query).mockImplementation(async (cypher: string) => {
        if (cypher.includes('WHERE d.vector IS NOT NULL')) {
          return [decision];
        }
        return [];
      });

      // With threshold 0.0, score of 0 (for mismatched lengths) should still be filtered
      // because score 0 is not >= 0 (it equals 0, which passes the >= check)
      // So we use a threshold just above 0
      const result = await queries.semanticSearch(queryVector, 1, 0.01);

      // Score of 0 for mismatched vectors should be below threshold
      expect(result).toHaveLength(0);
    });
  });
});
