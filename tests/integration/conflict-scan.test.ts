/**
 * T028: Integration tests for full conflict scan workflow
 *
 * Tests the complete scan pipeline from ConflictService through to results.
 *
 * Feature: 006-decision-conflict-detection
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { DecisionNode } from '../../src/models/decision-node.js';
import type {
  CycleDetectionResult,
  DeprecatedReferenceResult,
} from '../../src/services/conflict/conflict-queries.js';

// Mock dependencies
const mockKuzuService = {
  initialize: vi.fn(),
  close: vi.fn(),
};

const mockDismissedStore = {
  load: vi.fn().mockResolvedValue([]),
  save: vi.fn(),
  remove: vi.fn(),
  isDismissed: vi.fn().mockResolvedValue(false),
  get: vi.fn().mockResolvedValue(null),
};

/**
 * Helper to create a mock decision node with realistic content
 */
function createDecision(overrides: Partial<DecisionNode> & { tags?: string[] } = {}): DecisionNode {
  const { tags = [], ...rest } = overrides;
  const tagContent = tags.length > 0 ? `tags: [${tags.map(t => `"${t}"`).join(', ')}]` : '';

  return {
    id: 'ADR-001',
    type: 'adr',
    title: 'Test Decision',
    status: 'accepted',
    date: '2024-01-01',
    content: `---\n${tagContent}\n---\n\nTest decision content`,
    contentHash: 'abc123',
    vector: null,
    indexedAt: '2024-01-01T00:00:00.000Z',
    ...rest,
  };
}

/**
 * Create normalized vector for testing semantic similarity
 */
function createVector(seed: number, dimensions: number = 384): number[] {
  const vector: number[] = [];
  let sum = 0;
  for (let i = 0; i < dimensions; i++) {
    const val = Math.sin(seed * (i + 1)) * 0.5 + 0.5;
    vector.push(val);
    sum += val * val;
  }
  const norm = Math.sqrt(sum);
  return vector.map(v => v / norm);
}

describe('Conflict Scan Integration', () => {
  let mockConflictQueries: any;

  beforeEach(() => {
    vi.clearAllMocks();

    // Set up mock ConflictQueries with default responses
    mockConflictQueries = {
      getAllDecisions: vi.fn().mockResolvedValue([]),
      getDecision: vi.fn().mockResolvedValue(null),
      getDecisionsWithVectors: vi.fn().mockResolvedValue([]),
      findDeprecatedReferences: vi.fn().mockResolvedValue([]),
      detectSupersessionCycles: vi.fn().mockResolvedValue([]),
      hasRelationship: vi.fn().mockResolvedValue(false),
    };
  });

  describe('full scan workflow', () => {
    it('should scan repository with no conflicts', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', tags: ['frontend'] }),
        createDecision({ id: 'ADR-002', tags: ['backend'] }),
        createDecision({ id: 'ADR-003', tags: ['database'] }),
      ];
      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.getDecisionsWithVectors.mockResolvedValue([]);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      expect(result.conflicts).toHaveLength(0);
      expect(result.summary.decisionsScanned).toBe(3);
      expect(result.summary.conflictsFound).toBe(0);
    });

    it('should detect semantic conflicts across repository', async () => {
      // Create decisions with similar vectors that will trigger semantic detection
      const vector1 = createVector(1);
      const vector2 = createVector(1); // Same seed = identical vector

      const decisions = [
        createDecision({
          id: 'ADR-001',
          vector: vector1,
          status: 'accepted',
          content: 'Use React for frontend development.',
        }),
        createDecision({
          id: 'ADR-002',
          vector: vector2,
          status: 'accepted',
          content: 'Avoid React due to complexity.',
        }),
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.getDecisionsWithVectors.mockResolvedValue(decisions);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      expect(result.conflicts.length).toBeGreaterThan(0);
      expect(result.conflicts.some(c => c.type === 'semantic')).toBe(true);
    });

    it('should detect status conflicts (deprecated references)', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', status: 'deprecated' }),
        createDecision({ id: 'ADR-002', status: 'accepted' }),
      ];

      const deprecatedRefs: DeprecatedReferenceResult[] = [
        {
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
          referencedStatus: 'deprecated',
        },
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.findDeprecatedReferences.mockResolvedValue(deprecatedRefs);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      expect(result.conflicts.some(c => c.type === 'status')).toBe(true);
    });

    it('should detect structural conflicts (cycles)', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', status: 'accepted' }),
        createDecision({ id: 'ADR-002', status: 'accepted' }),
      ];

      const cycles: CycleDetectionResult[] = [
        { hasCycle: true, cyclePath: ['ADR-001', 'ADR-002', 'ADR-001'] },
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.detectSupersessionCycles.mockResolvedValue(cycles);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      expect(result.conflicts.some(c => c.type === 'structural')).toBe(true);
    });

    it('should detect scope conflicts (tag overlap without relationship)', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' }),
        createDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'accepted' }),
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      expect(result.conflicts.some(c => c.type === 'scope')).toBe(true);
    });
  });

  describe('filtering options', () => {
    it('should filter conflicts by severity', async () => {
      // Create decisions that will generate different severity conflicts
      const decisions = [
        createDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' }),
        createDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'proposed' }),
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      // Filter for 'critical' only
      const result = await service.scan({ severity: 'critical' });

      // All returned conflicts should be critical severity
      for (const conflict of result.conflicts) {
        expect(conflict.severity).toBe('critical');
      }
    });

    it('should filter conflicts by type', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', status: 'accepted' }),
        createDecision({ id: 'ADR-002', status: 'accepted' }),
      ];

      const cycles: CycleDetectionResult[] = [
        { hasCycle: true, cyclePath: ['ADR-001', 'ADR-002', 'ADR-001'] },
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.detectSupersessionCycles.mockResolvedValue(cycles);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      // Filter for 'structural' only
      const result = await service.scan({ type: 'structural' });

      // Should only detect structural conflicts
      for (const conflict of result.conflicts) {
        expect(conflict.type).toBe('structural');
      }
    });

    it('should exclude dismissed conflicts by default', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' }),
        createDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'accepted' }),
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);
      mockDismissedStore.isDismissed.mockResolvedValue(true);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      // All conflicts should be filtered out since they're dismissed
      expect(result.conflicts).toHaveLength(0);
    });

    it('should include dismissed conflicts when requested', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' }),
        createDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'accepted' }),
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);
      // Still return true for isDismissed, but includeDismissed should bypass filtering
      mockDismissedStore.isDismissed.mockResolvedValue(true);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan({ includeDismissed: true });

      // Should have conflicts since we're including dismissed
      expect(result.conflicts.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('scan summary', () => {
    it('should generate accurate summary statistics', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' }),
        createDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'accepted' }),
        createDecision({ id: 'ADR-003', tags: ['frontend', 'react'], status: 'accepted' }),
        createDecision({ id: 'ADR-004', tags: ['frontend', 'react'], status: 'accepted' }),
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      expect(result.summary.decisionsScanned).toBe(4);
      expect(result.summary.conflictsFound).toBe(result.conflicts.length);
      expect(result.summary.bySeverity).toBeDefined();
      expect(result.summary.byType).toBeDefined();
    });

    it('should categorize conflicts by severity in summary', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' }),
        createDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'accepted' }),
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      // Summary should have severity breakdown
      const severityTotal =
        (result.summary.bySeverity.critical || 0) +
        (result.summary.bySeverity.warning || 0) +
        (result.summary.bySeverity.info || 0);

      expect(severityTotal).toBe(result.summary.conflictsFound);
    });

    it('should categorize conflicts by type in summary', async () => {
      const decisions = [
        createDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' }),
        createDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'accepted' }),
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      // Summary should have type breakdown
      const typeTotal =
        (result.summary.byType.semantic || 0) +
        (result.summary.byType.status || 0) +
        (result.summary.byType.structural || 0) +
        (result.summary.byType.scope || 0);

      expect(typeTotal).toBe(result.summary.conflictsFound);
    });
  });

  describe('large repository simulation', () => {
    it('should handle scanning many decisions efficiently', async () => {
      // Create 50+ decisions to simulate larger repository
      const decisions: DecisionNode[] = [];
      for (let i = 1; i <= 50; i++) {
        decisions.push(
          createDecision({
            id: `ADR-${String(i).padStart(3, '0')}`,
            tags: [`topic-${i}`], // Unique tags to avoid false positives
            status: 'accepted',
          })
        );
      }

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);

      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      // Primary test: scan completes successfully with correct decision count
      expect(result.summary.decisionsScanned).toBe(50);
      expect(result.summary).toBeDefined();
      expect(result.conflicts).toBeDefined();
      expect(Array.isArray(result.conflicts)).toBe(true);
    });
  });
});
