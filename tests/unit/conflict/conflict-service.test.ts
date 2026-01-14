/**
 * T016: Unit tests for ConflictService
 *
 * Tests the main conflict service orchestrating all detectors.
 *
 * Feature: 006-decision-conflict-detection
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { DecisionNode } from '../../../src/models/decision-node.js';
import type { DismissedConflict } from '../../../src/models/conflict.js';

// Mock dependencies
const mockKuzuService = {
  initialize: vi.fn(),
  close: vi.fn(),
};

const mockConflictQueries = {
  getAllDecisions: vi.fn(),
  getDecision: vi.fn(),
  getDecisionsWithVectors: vi.fn(),
  findDeprecatedReferences: vi.fn(),
  detectSupersessionCycles: vi.fn(),
  hasRelationship: vi.fn(),
};

const mockDismissedStore = {
  load: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  isDismissed: vi.fn(),
  get: vi.fn(),
};

/**
 * Helper to create a mock decision node
 */
function createMockDecision(overrides: Partial<DecisionNode> = {}): DecisionNode {
  return {
    id: 'ADR-001',
    status: 'accepted',
    content: 'Test decision content\ntags: [test]',
    vector: null,
    ...overrides,
  };
}

describe('ConflictService', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default mock implementations
    mockConflictQueries.getAllDecisions.mockResolvedValue([]);
    mockConflictQueries.getDecision.mockResolvedValue(null);
    mockConflictQueries.getDecisionsWithVectors.mockResolvedValue([]);
    mockConflictQueries.findDeprecatedReferences.mockResolvedValue([]);
    mockConflictQueries.detectSupersessionCycles.mockResolvedValue([]);
    mockConflictQueries.hasRelationship.mockResolvedValue(false);
    mockDismissedStore.load.mockResolvedValue([]);
    mockDismissedStore.isDismissed.mockResolvedValue(false);
    mockDismissedStore.get.mockResolvedValue(null);
  });

  describe('scan', () => {
    it('should return empty conflicts when no decisions exist', async () => {
      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      expect(result.conflicts).toHaveLength(0);
      expect(result.summary.conflictsFound).toBe(0);
    });

    it('should return summary with decision count', async () => {
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];
      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      expect(result.summary.decisionsScanned).toBe(2);
    });

    it('should filter conflicts by severity', async () => {
      // Create decisions that will generate conflicts
      const vector1 = Array(384).fill(0.5);
      const vector2 = Array(384).fill(0.5);

      const decisions = [
        createMockDecision({ id: 'ADR-001', vector: vector1, status: 'accepted' }),
        createMockDecision({ id: 'ADR-002', vector: vector2, status: 'accepted' }),
      ];
      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.getDecisionsWithVectors.mockResolvedValue(decisions);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      // Filter by 'info' severity - should not return critical conflicts
      const result = await service.scan({ severity: 'info' });

      // All returned conflicts should be info severity
      for (const conflict of result.conflicts) {
        expect(conflict.severity).toBe('info');
      }
    });

    it('should filter conflicts by type', async () => {
      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      // Filter by 'semantic' type only
      const result = await service.scan({ type: 'semantic' });

      // Should only run semantic detector
      expect(mockConflictQueries.findDeprecatedReferences).not.toHaveBeenCalled();
      expect(mockConflictQueries.detectSupersessionCycles).not.toHaveBeenCalled();
    });

    it('should exclude dismissed conflicts by default', async () => {
      const decisions = [createMockDecision({ id: 'ADR-001' })];
      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockDismissedStore.isDismissed.mockResolvedValue(true);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.scan();

      // Dismissed conflicts should be filtered out
      expect(result.conflicts).toHaveLength(0);
    });

    it('should include dismissed conflicts when requested', async () => {
      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      await service.scan({ includeDismissed: true });

      // Should not check isDismissed for filtering
      // (isDismissed might still be called but results won't be filtered)
    });
  });

  describe('check', () => {
    it('should throw error when decision not found', async () => {
      mockConflictQueries.getDecision.mockResolvedValue(null);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      await expect(service.check('ADR-999')).rejects.toThrow('Decision not found');
    });

    it('should return empty array when no conflicts exist', async () => {
      const decision = createMockDecision({ id: 'ADR-001' });
      mockConflictQueries.getDecision.mockResolvedValue(decision);
      mockConflictQueries.getAllDecisions.mockResolvedValue([decision]);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const conflicts = await service.check('ADR-001');

      expect(conflicts).toHaveLength(0);
    });

    it('should use custom threshold from options', async () => {
      const decision = createMockDecision({ id: 'ADR-001' });
      mockConflictQueries.getDecision.mockResolvedValue(decision);
      mockConflictQueries.getAllDecisions.mockResolvedValue([decision]);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const conflicts = await service.check('ADR-001', { threshold: 0.5 });

      expect(conflicts).toBeDefined();
    });

    it('should filter out dismissed conflicts', async () => {
      const decision = createMockDecision({ id: 'ADR-001' });
      mockConflictQueries.getDecision.mockResolvedValue(decision);
      mockConflictQueries.getAllDecisions.mockResolvedValue([decision]);
      mockDismissedStore.isDismissed.mockResolvedValue(true);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const conflicts = await service.check('ADR-001');

      // All conflicts should be filtered
      expect(conflicts).toHaveLength(0);
    });
  });

  describe('dismiss', () => {
    it('should throw error if reason is too short', async () => {
      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      await expect(service.dismiss('conflict-semantic-abc123', 'short')).rejects.toThrow(
        'at least 10 characters'
      );
    });

    it('should throw error if expiry is in the past', async () => {
      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const pastDate = new Date('2020-01-01');

      await expect(
        service.dismiss('conflict-semantic-abc123', 'Valid reason with enough characters', pastDate)
      ).rejects.toThrow('future');
    });

    it('should throw error if conflict is already dismissed', async () => {
      mockDismissedStore.get.mockResolvedValue({
        id: 'conflict-semantic-abc123',
        type: 'semantic',
        decisions: ['ADR-001', 'ADR-002'],
        dismissedAt: new Date(),
        justification: 'Already dismissed',
      });

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      await expect(
        service.dismiss('conflict-semantic-abc123', 'Valid reason with enough characters')
      ).rejects.toThrow('already dismissed');
    });

    it('should save dismissed conflict with valid input', async () => {
      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      await service.dismiss('conflict-semantic-abc123', 'Valid reason with enough characters');

      expect(mockDismissedStore.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'conflict-semantic-abc123',
          type: 'semantic',
          justification: 'Valid reason with enough characters',
        })
      );
    });

    it('should include expiry date when provided', async () => {
      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const futureDate = new Date('2030-01-01');

      await service.dismiss('conflict-semantic-abc123', 'Valid reason with enough characters', futureDate);

      expect(mockDismissedStore.save).toHaveBeenCalledWith(
        expect.objectContaining({
          expiresAt: futureDate,
        })
      );
    });
  });

  describe('getDismissed', () => {
    it('should return all dismissed conflicts from store', async () => {
      const dismissed: DismissedConflict[] = [
        {
          id: 'conflict-semantic-abc123',
          type: 'semantic',
          decisions: ['ADR-001', 'ADR-002'],
          dismissedAt: new Date(),
          justification: 'Test reason',
        },
      ];
      mockDismissedStore.load.mockResolvedValue(dismissed);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.getDismissed();

      expect(result).toEqual(dismissed);
    });
  });

  describe('restore', () => {
    it('should throw error if conflict is not dismissed', async () => {
      mockDismissedStore.remove.mockResolvedValue(false);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      await expect(service.restore('conflict-semantic-abc123')).rejects.toThrow('not dismissed');
    });

    it('should remove dismissed conflict from store', async () => {
      mockDismissedStore.remove.mockResolvedValue(true);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      await service.restore('conflict-semantic-abc123');

      expect(mockDismissedStore.remove).toHaveBeenCalledWith('conflict-semantic-abc123');
    });
  });

  describe('isDismissed', () => {
    it('should delegate to dismissed store', async () => {
      mockDismissedStore.isDismissed.mockResolvedValue(true);

      const { ConflictService } = await import('../../../src/services/conflict/conflict-service.js');

      const service = new ConflictService({
        kuzuService: mockKuzuService as any,
        conflictQueries: mockConflictQueries as any,
        dismissedStore: mockDismissedStore as any,
      });

      const result = await service.isDismissed('conflict-semantic-abc123');

      expect(result).toBe(true);
      expect(mockDismissedStore.isDismissed).toHaveBeenCalledWith('conflict-semantic-abc123');
    });
  });
});
