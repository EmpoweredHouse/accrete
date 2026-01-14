/**
 * T035: Unit tests for ResolutionGenerator
 *
 * Tests resolution suggestion generation for each conflict type.
 *
 * Feature: 006-decision-conflict-detection
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ResolutionGenerator } from '../../../src/services/conflict/resolution.js';
import type { Conflict } from '../../../src/models/conflict.js';

/**
 * Helper to create a mock conflict
 */
function createMockConflict(overrides: Partial<Conflict> = {}): Conflict {
  return {
    id: 'conflict-semantic-abc123',
    type: 'semantic',
    severity: 'warning',
    decisions: ['ADR-001', 'ADR-002'],
    primaryDecision: 'ADR-001',
    secondaryDecision: 'ADR-002',
    description: 'Test conflict description',
    evidence: {},
    resolutions: [],
    detectedAt: new Date(),
    ...overrides,
  };
}

describe('ResolutionGenerator', () => {
  let generator: ResolutionGenerator;

  beforeEach(() => {
    generator = new ResolutionGenerator();
  });

  describe('semantic conflict resolutions', () => {
    it('should suggest supersede for very high similarity', () => {
      const conflict = createMockConflict({
        type: 'semantic',
        evidence: {
          similarityScore: 0.95,
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'supersede')).toBe(true);
      const supersede = resolutions.find(r => r.action === 'supersede');
      expect(supersede?.priority).toBe(1);
    });

    it('should suggest modify_scope when contradictions exist', () => {
      const conflict = createMockConflict({
        type: 'semantic',
        evidence: {
          similarityScore: 0.87,
          contradictoryPhrases: [['use PostgreSQL', 'avoid PostgreSQL']],
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'modify_scope')).toBe(true);
    });

    it('should suggest add_relationship when contradictions exist', () => {
      const conflict = createMockConflict({
        type: 'semantic',
        evidence: {
          contradictoryPhrases: [['use React', 'avoid React']],
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'add_relationship')).toBe(true);
    });

    it('should always include dismiss option', () => {
      const conflict = createMockConflict({
        type: 'semantic',
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'dismiss')).toBe(true);
    });

    it('should include conflict ID in dismiss command', () => {
      const conflict = createMockConflict({
        type: 'semantic',
        id: 'conflict-semantic-xyz789',
      });

      const resolutions = generator.generateResolutions(conflict);
      const dismiss = resolutions.find(r => r.action === 'dismiss');

      expect(dismiss?.command).toContain('conflict-semantic-xyz789');
    });
  });

  describe('status conflict resolutions', () => {
    it('should suggest update_reference with superseding decision', () => {
      const conflict = createMockConflict({
        type: 'status',
        primaryDecision: 'ADR-002',
        secondaryDecision: 'ADR-001',
        evidence: {
          referencedStatus: 'superseded',
          supersedingDecision: 'ADR-003',
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'update_reference')).toBe(true);
      const updateRef = resolutions.find(r => r.action === 'update_reference');
      expect(updateRef?.description).toContain('ADR-003');
    });

    it('should suggest update_reference for deprecated reference', () => {
      const conflict = createMockConflict({
        type: 'status',
        evidence: {
          referencedStatus: 'deprecated',
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'update_reference')).toBe(true);
      const updateRef = resolutions.find(r => r.action === 'update_reference');
      expect(updateRef?.description).toContain('deprecated');
    });

    it('should suggest review of referenced decision', () => {
      const conflict = createMockConflict({
        type: 'status',
        secondaryDecision: 'ADR-001',
        evidence: {
          referencedStatus: 'deprecated',
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'review')).toBe(true);
      const review = resolutions.find(r => r.action === 'review');
      expect(review?.command).toContain('ADR-001');
    });

    it('should include dismiss option with appropriate context', () => {
      const conflict = createMockConflict({
        type: 'status',
        evidence: {
          referencedStatus: 'superseded',
        },
      });

      const resolutions = generator.generateResolutions(conflict);
      const dismiss = resolutions.find(r => r.action === 'dismiss');

      expect(dismiss).toBeDefined();
      expect(dismiss?.description).toContain('superseded');
    });
  });

  describe('structural conflict resolutions', () => {
    it('should suggest remove_link to break cycle', () => {
      const conflict = createMockConflict({
        type: 'structural',
        decisions: ['ADR-001', 'ADR-002'],
        evidence: {
          cyclePath: ['ADR-001', 'ADR-002', 'ADR-001'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'remove_link')).toBe(true);
      const removeLink = resolutions.find(r => r.action === 'remove_link');
      expect(removeLink?.priority).toBe(1);
    });

    it('should suggest restructure for complex cycles', () => {
      const conflict = createMockConflict({
        type: 'structural',
        decisions: ['ADR-001', 'ADR-002', 'ADR-003'],
        evidence: {
          cyclePath: ['ADR-001', 'ADR-002', 'ADR-003', 'ADR-001'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'restructure')).toBe(true);
      const restructure = resolutions.find(r => r.action === 'restructure');
      expect(restructure?.description).toContain('ADR-001');
    });

    it('should include cycle path in remove_link description', () => {
      const conflict = createMockConflict({
        type: 'structural',
        evidence: {
          cyclePath: ['ADR-001', 'ADR-002', 'ADR-003', 'ADR-001'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);
      const removeLink = resolutions.find(r => r.action === 'remove_link');

      // Should suggest removing link from ADR-003 to ADR-001
      expect(removeLink?.description).toContain('ADR-003');
      expect(removeLink?.description).toContain('ADR-001');
    });

    it('should include dismiss option with warning', () => {
      const conflict = createMockConflict({
        type: 'structural',
        evidence: {
          cyclePath: ['ADR-001', 'ADR-002', 'ADR-001'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);
      const dismiss = resolutions.find(r => r.action === 'dismiss');

      expect(dismiss).toBeDefined();
      expect(dismiss?.description.toLowerCase()).toContain('not recommended');
    });
  });

  describe('scope conflict resolutions', () => {
    it('should suggest add_relationship as primary resolution', () => {
      const conflict = createMockConflict({
        type: 'scope',
        evidence: {
          tagOverlap: ['database', 'storage'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'add_relationship')).toBe(true);
      const addRelationship = resolutions.find(r => r.action === 'add_relationship');
      expect(addRelationship?.priority).toBe(1);
    });

    it('should suggest supersede option', () => {
      const conflict = createMockConflict({
        type: 'scope',
        primaryDecision: 'ADR-001',
        secondaryDecision: 'ADR-002',
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'supersede')).toBe(true);
    });

    it('should suggest modify_scope with tag information', () => {
      const conflict = createMockConflict({
        type: 'scope',
        evidence: {
          tagOverlap: ['database', 'storage', 'postgresql'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'modify_scope')).toBe(true);
      const modifyScope = resolutions.find(r => r.action === 'modify_scope');
      expect(modifyScope?.description).toContain('database');
      expect(modifyScope?.description).toContain('storage');
    });

    it('should include dismiss option', () => {
      const conflict = createMockConflict({
        type: 'scope',
      });

      const resolutions = generator.generateResolutions(conflict);

      expect(resolutions.some(r => r.action === 'dismiss')).toBe(true);
    });
  });

  describe('resolution metadata', () => {
    it('should include command for each resolution', () => {
      const conflict = createMockConflict({
        type: 'semantic',
        evidence: {
          similarityScore: 0.95,
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      for (const resolution of resolutions) {
        expect(resolution.command).toBeDefined();
        expect(resolution.command.length).toBeGreaterThan(0);
      }
    });

    it('should include priority for each resolution', () => {
      const conflict = createMockConflict({
        type: 'scope',
        evidence: {
          tagOverlap: ['database'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      for (const resolution of resolutions) {
        expect(resolution.priority).toBeDefined();
        expect(resolution.priority).toBeGreaterThan(0);
      }
    });

    it('should include description for each resolution', () => {
      const conflict = createMockConflict({
        type: 'status',
        evidence: {
          referencedStatus: 'deprecated',
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      for (const resolution of resolutions) {
        expect(resolution.description).toBeDefined();
        expect(resolution.description.length).toBeGreaterThan(10);
      }
    });

    it('should order resolutions by priority', () => {
      const conflict = createMockConflict({
        type: 'scope',
        evidence: {
          tagOverlap: ['database'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);

      // Check priorities are in ascending order
      for (let i = 1; i < resolutions.length; i++) {
        expect(resolutions[i].priority).toBeGreaterThanOrEqual(resolutions[i - 1].priority);
      }
    });
  });

  describe('edge cases', () => {
    it('should handle conflict with minimal evidence', () => {
      const conflict = createMockConflict({
        type: 'semantic',
        evidence: {},
      });

      const resolutions = generator.generateResolutions(conflict);

      // Should at least have dismiss option
      expect(resolutions.length).toBeGreaterThan(0);
      expect(resolutions.some(r => r.action === 'dismiss')).toBe(true);
    });

    it('should handle unknown conflict type', () => {
      const conflict = createMockConflict({
        type: 'unknown' as any,
      });

      const resolutions = generator.generateResolutions(conflict);

      // Should provide default resolutions
      expect(resolutions.length).toBeGreaterThan(0);
      expect(resolutions.some(r => r.action === 'review')).toBe(true);
      expect(resolutions.some(r => r.action === 'dismiss')).toBe(true);
    });

    it('should include decision IDs in commands', () => {
      const conflict = createMockConflict({
        type: 'scope',
        primaryDecision: 'PDR-001',
        secondaryDecision: 'PDR-002',
        evidence: {
          tagOverlap: ['api'],
        },
      });

      const resolutions = generator.generateResolutions(conflict);
      const addRelationship = resolutions.find(r => r.action === 'add_relationship');

      expect(addRelationship?.command).toContain('PDR-001');
      expect(addRelationship?.command).toContain('PDR-002');
    });
  });
});
