/**
 * T037: Integration tests for conflict dismiss workflow
 *
 * Tests the complete dismiss/restore lifecycle through ConflictService.
 *
 * Feature: 006-decision-conflict-detection
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';

describe('Conflict Dismiss Integration', () => {
  let tempDir: string;
  let mockKuzuService: any;
  let mockConflictQueries: any;

  beforeEach(async () => {
    vi.clearAllMocks();

    // Create temp directory for dismiss store
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'accrete-dismiss-test-'));

    // Ensure .accrete directory exists
    await fs.mkdir(path.join(tempDir, '.accrete'), { recursive: true });

    // Set up mocks
    mockKuzuService = {
      initialize: vi.fn(),
      close: vi.fn(),
    };

    mockConflictQueries = {
      getAllDecisions: vi.fn().mockResolvedValue([]),
      getDecision: vi.fn().mockResolvedValue(null),
      getDecisionsWithVectors: vi.fn().mockResolvedValue([]),
      findDeprecatedReferences: vi.fn().mockResolvedValue([]),
      detectSupersessionCycles: vi.fn().mockResolvedValue([]),
      hasRelationship: vi.fn().mockResolvedValue(false),
    };
  });

  afterEach(async () => {
    // Clean up temp directory
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  describe('dismiss workflow', () => {
    it('should dismiss a conflict with valid justification', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      // Dismiss a conflict
      const conflictId = 'conflict-semantic-abc123';
      const reason = 'This is intentional duplication for educational purposes';

      await service.dismiss(conflictId, reason);

      // Verify it's dismissed
      const isDismissed = await service.isDismissed(conflictId);
      expect(isDismissed).toBe(true);
    });

    it('should persist dismissed conflicts across service instances', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      // First instance - dismiss a conflict
      const dismissedStore1 = new DismissedStore(tempDir);
      const service1 = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore: dismissedStore1,
      });

      const conflictId = 'conflict-scope-xyz789';
      await service1.dismiss(conflictId, 'Valid reason for dismissal here');

      // Second instance - check if still dismissed
      const dismissedStore2 = new DismissedStore(tempDir);
      const service2 = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore: dismissedStore2,
      });

      const isDismissed = await service2.isDismissed(conflictId);
      expect(isDismissed).toBe(true);
    });

    it('should restore a dismissed conflict', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      const conflictId = 'conflict-structural-def456';

      // Dismiss
      await service.dismiss(conflictId, 'Temporary dismissal for testing');
      expect(await service.isDismissed(conflictId)).toBe(true);

      // Restore
      await service.restore(conflictId);
      expect(await service.isDismissed(conflictId)).toBe(false);
    });

    it('should handle temporary dismissal with expiry', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      const conflictId = 'conflict-status-ghi789';
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // 1 day from now

      await service.dismiss(conflictId, 'Temporary dismissal with expiry', futureDate);

      // Should still be dismissed
      const isDismissed = await service.isDismissed(conflictId);
      expect(isDismissed).toBe(true);

      // Get dismissed to check expiry is set
      const dismissed = await service.getDismissed();
      const found = dismissed.find(d => d.id === conflictId);
      expect(found?.expiresAt).toBeDefined();
    });

    it('should reject dismissal with short justification', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      const conflictId = 'conflict-semantic-short';

      await expect(
        service.dismiss(conflictId, 'too short')
      ).rejects.toThrow('at least 10 characters');
    });

    it('should reject dismissal of already dismissed conflict', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      const conflictId = 'conflict-scope-duplicate';
      await service.dismiss(conflictId, 'First valid dismissal reason');

      await expect(
        service.dismiss(conflictId, 'Second attempt to dismiss')
      ).rejects.toThrow('already dismissed');
    });

    it('should reject restoring non-dismissed conflict', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      const conflictId = 'conflict-semantic-never-dismissed';

      await expect(
        service.restore(conflictId)
      ).rejects.toThrow('not dismissed');
    });
  });

  describe('scan with dismissed conflicts', () => {
    it('should exclude dismissed conflicts from scan by default', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      // Set up decisions that will trigger a scope conflict
      const decisions = [
        {
          id: 'ADR-001',
          type: 'adr',
          title: 'Decision 1',
          status: 'accepted',
          date: '2024-01-01',
          content: '---\ntags: ["database", "storage"]\n---\n\nContent',
          contentHash: 'abc',
          vector: null,
          indexedAt: '2024-01-01T00:00:00.000Z',
        },
        {
          id: 'ADR-002',
          type: 'adr',
          title: 'Decision 2',
          status: 'accepted',
          date: '2024-01-02',
          content: '---\ntags: ["database", "storage"]\n---\n\nContent',
          contentHash: 'def',
          vector: null,
          indexedAt: '2024-01-02T00:00:00.000Z',
        },
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      // First scan - should find conflict
      const result1 = await service.scan();
      expect(result1.conflicts.length).toBeGreaterThan(0);

      // Dismiss all found conflicts
      for (const conflict of result1.conflicts) {
        await service.dismiss(conflict.id, 'Dismissing for test purposes');
      }

      // Second scan - should be empty (dismissed)
      const result2 = await service.scan();
      expect(result2.conflicts).toHaveLength(0);
    });

    it('should include dismissed conflicts when requested', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const decisions = [
        {
          id: 'ADR-001',
          type: 'adr',
          title: 'Decision 1',
          status: 'accepted',
          date: '2024-01-01',
          content: '---\ntags: ["frontend", "react"]\n---\n\nContent',
          contentHash: 'abc',
          vector: null,
          indexedAt: '2024-01-01T00:00:00.000Z',
        },
        {
          id: 'ADR-002',
          type: 'adr',
          title: 'Decision 2',
          status: 'accepted',
          date: '2024-01-02',
          content: '---\ntags: ["frontend", "react"]\n---\n\nContent',
          contentHash: 'def',
          vector: null,
          indexedAt: '2024-01-02T00:00:00.000Z',
        },
      ];

      mockConflictQueries.getAllDecisions.mockResolvedValue(decisions);
      mockConflictQueries.hasRelationship.mockResolvedValue(false);

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      // First scan - find and dismiss conflicts
      const result1 = await service.scan();
      const conflictCount = result1.conflicts.length;
      expect(conflictCount).toBeGreaterThan(0);

      for (const conflict of result1.conflicts) {
        await service.dismiss(conflict.id, 'Dismissing for test purposes');
      }

      // Scan with includeDismissed - should find them again
      const result2 = await service.scan({ includeDismissed: true });
      expect(result2.conflicts.length).toBe(conflictCount);
    });
  });

  describe('list dismissed conflicts', () => {
    it('should return all dismissed conflicts', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      // Dismiss multiple conflicts
      await service.dismiss('conflict-semantic-001', 'First dismissal reason');
      await service.dismiss('conflict-scope-002', 'Second dismissal reason');
      await service.dismiss('conflict-status-003', 'Third dismissal reason');

      const dismissed = await service.getDismissed();
      expect(dismissed).toHaveLength(3);
      expect(dismissed.map(d => d.id)).toContain('conflict-semantic-001');
      expect(dismissed.map(d => d.id)).toContain('conflict-scope-002');
      expect(dismissed.map(d => d.id)).toContain('conflict-status-003');
    });

    it('should include dismissal metadata', async () => {
      const { ConflictService } = await import('../../src/services/conflict/conflict-service.js');
      const { DismissedStore } = await import('../../src/services/conflict/dismissed-store.js');

      const dismissedStore = new DismissedStore(tempDir);
      const service = new ConflictService({
        kuzuService: mockKuzuService,
        conflictQueries: mockConflictQueries,
        dismissedStore,
      });

      const conflictId = 'conflict-structural-meta';
      const reason = 'Testing metadata persistence';

      await service.dismiss(conflictId, reason);

      const dismissed = await service.getDismissed();
      const found = dismissed.find(d => d.id === conflictId);

      expect(found).toBeDefined();
      expect(found?.justification).toBe(reason);
      expect(found?.dismissedAt).toBeInstanceOf(Date);
      expect(found?.type).toBe('structural');
    });
  });
});
