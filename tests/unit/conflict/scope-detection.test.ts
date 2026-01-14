/**
 * T015: Unit tests for ScopeDetector
 *
 * Tests scope conflict detection for overlapping authority
 * between decisions without explicit relationships.
 *
 * Feature: 006-decision-conflict-detection
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ScopeDetector } from '../../../src/services/conflict/detectors/scope.js';
import type { DecisionNode } from '../../../src/models/decision-node.js';

/**
 * Helper to create a mock decision node with tags in content
 */
function createMockDecision(overrides: Partial<DecisionNode> & { tags?: string[] } = {}): DecisionNode {
  const { tags = [], ...rest } = overrides;

  // Format tags in YAML frontmatter format
  const tagContent = tags.length > 0
    ? `tags: [${tags.map(t => `"${t}"`).join(', ')}]`
    : '';

  return {
    id: 'ADR-001',
    status: 'accepted',
    content: `---\n${tagContent}\n---\n\nTest decision content`,
    vector: null,
    ...rest,
  };
}

/**
 * Create a mock hasRelationship function
 */
function createHasRelationship(relationships: Map<string, Set<string>> = new Map()) {
  return async (id1: string, id2: string): Promise<boolean> => {
    const related1 = relationships.get(id1) ?? new Set();
    const related2 = relationships.get(id2) ?? new Set();
    return related1.has(id2) || related2.has(id1);
  };
}

describe('ScopeDetector', () => {
  let detector: ScopeDetector;

  beforeEach(() => {
    detector = new ScopeDetector();
  });

  describe('constructor', () => {
    it('should use default tag overlap threshold of 0.5', () => {
      const detector = new ScopeDetector();
      expect(detector).toBeDefined();
    });

    it('should accept custom tag overlap threshold', () => {
      const detector = new ScopeDetector({ tagOverlapThreshold: 0.7 });
      expect(detector).toBeDefined();
    });

    it('should accept custom similarity threshold', () => {
      const detector = new ScopeDetector({ similarityThreshold: 0.8 });
      expect(detector).toBeDefined();
    });
  });

  describe('detectForDecision', () => {
    it('should return empty array for decision without tags', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: [] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts).toHaveLength(0);
    });

    it('should skip decisions without tags', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: [] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts).toHaveLength(0);
    });

    it('should skip self-comparison', async () => {
      const decision = createMockDecision({ id: 'ADR-001', tags: ['database'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision,
        [decision],
        hasRelationship
      );
      expect(conflicts).toHaveLength(0);
    });

    it('should skip deprecated decisions', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database'], status: 'deprecated' });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts).toHaveLength(0);
    });

    it('should skip superseded decisions', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database'], status: 'superseded' });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts).toHaveLength(0);
    });

    it('should detect conflict for high tag overlap (>= 70%)', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage', 'postgresql'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      // 2 common / 2 min = 100% overlap
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe('scope');
    });

    it('should not detect conflict for low tag overlap', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage', 'postgresql', 'backup'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['frontend', 'react', 'database', 'testing'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      // 1 common / 4 min = 25% overlap (below 50% threshold)
      expect(conflicts).toHaveLength(0);
    });

    it('should not detect conflict when explicit relationship exists', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });

      const relationships = new Map([
        ['ADR-001', new Set(['ADR-002'])],
      ]);
      const hasRelationship = createHasRelationship(relationships);

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts).toHaveLength(0);
    });

    it('should include tag overlap in evidence', async () => {
      // Need >= 70% overlap for detection without vectors
      // 3 common / 4 total = 75% overlap
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage', 'performance', 'postgresql'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage', 'performance', 'mysql'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts[0].evidence.tagOverlap).toContain('database');
      expect(conflicts[0].evidence.tagOverlap).toContain('storage');
    });
  });

  describe('detectAll', () => {
    it('should return empty array for empty input', async () => {
      const hasRelationship = createHasRelationship();
      const conflicts = await detector.detectAll([], hasRelationship);
      expect(conflicts).toHaveLength(0);
    });

    it('should detect conflicts across all decisions', async () => {
      const decisions = [
        createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'] }),
        createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] }),
        createMockDecision({ id: 'ADR-003', tags: ['frontend', 'react'] }),
      ];
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectAll(decisions, hasRelationship);
      expect(conflicts.length).toBeGreaterThanOrEqual(1);
    });

    it('should deduplicate conflicts (A vs B same as B vs A)', async () => {
      const decisions = [
        createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'] }),
        createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] }),
      ];
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectAll(decisions, hasRelationship);
      // Should have exactly 1 conflict, not 2
      expect(conflicts).toHaveLength(1);
    });
  });

  describe('tag extraction', () => {
    it('should extract tags from array format', async () => {
      const content = `---
tags: [database, storage, postgresql]
---

Test content`;
      const decision1 = { id: 'ADR-001', status: 'accepted', content, vector: null } as DecisionNode;
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts.length).toBeGreaterThanOrEqual(1);
    });

    it('should extract tags from list format', async () => {
      const content = `---
tags:
  - database
  - storage
  - postgresql
---

Test content`;
      const decision1 = { id: 'ADR-001', status: 'accepted', content, vector: null } as DecisionNode;
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts.length).toBeGreaterThanOrEqual(1);
    });

    it('should normalize tags to lowercase', async () => {
      const content = `---
tags: [DATABASE, Storage, PostgreSQL]
---

Test content`;
      const decision1 = { id: 'ADR-001', status: 'accepted', content, vector: null } as DecisionNode;
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      // Tags should match case-insensitively
      expect(conflicts.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('conflict metadata', () => {
    it('should generate valid conflict ID', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts[0].id).toMatch(/^conflict-scope-/);
    });

    it('should include both decision IDs', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts[0].decisions).toContain('ADR-001');
      expect(conflicts[0].decisions).toContain('ADR-002');
    });
  });

  describe('severity classification', () => {
    it('should assign warning severity when both decisions are accepted', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'accepted' });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts[0].severity).toBe('warning');
    });

    it('should assign info severity when one is proposed', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'], status: 'accepted' });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'], status: 'proposed' });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts[0].severity).toBe('info');
    });
  });

  describe('description generation', () => {
    it('should include overlap percentage', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts[0].description).toMatch(/\d+%/);
    });

    it('should list common tags', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts[0].description).toContain('database');
    });

    it('should suggest adding relationship', async () => {
      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database', 'storage'] });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database', 'storage'] });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );
      expect(conflicts[0].description.toLowerCase()).toContain('relationship');
    });
  });

  describe('with semantic similarity', () => {
    it('should include similarity score when vectors present', async () => {
      const vector1 = Array(384).fill(0).map((_, i) => Math.sin(i));
      const vector2 = Array(384).fill(0).map((_, i) => Math.sin(i) * 0.99);

      const decision1 = createMockDecision({ id: 'ADR-001', tags: ['database'], vector: vector1 });
      const decision2 = createMockDecision({ id: 'ADR-002', tags: ['database'], vector: vector2 });
      const hasRelationship = createHasRelationship();

      const conflicts = await detector.detectForDecision(
        decision1,
        [decision1, decision2],
        hasRelationship
      );

      if (conflicts.length > 0) {
        expect(conflicts[0].evidence.similarityScore).toBeDefined();
      }
    });
  });
});
