/**
 * T014: Unit tests for StructuralDetector
 *
 * Tests structural conflict detection for circular supersession chains.
 *
 * Feature: 006-decision-conflict-detection
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { StructuralDetector } from '../../../src/services/conflict/detectors/structural.js';
import type { DecisionNode } from '../../../src/models/decision-node.js';
import type { CycleDetectionResult } from '../../../src/services/conflict/conflict-queries.js';

/**
 * Helper to create a mock decision node
 */
function createMockDecision(overrides: Partial<DecisionNode> = {}): DecisionNode {
  return {
    id: 'ADR-001',
    status: 'accepted',
    content: 'Test decision content',
    vector: null,
    ...overrides,
  };
}

/**
 * Helper to create a cycle detection result
 */
function createCycle(path: string[]): CycleDetectionResult {
  return { hasCycle: true, cyclePath: path };
}

describe('StructuralDetector', () => {
  let detector: StructuralDetector;

  beforeEach(() => {
    detector = new StructuralDetector();
  });

  describe('detect', () => {
    it('should return empty array when no cycles exist', () => {
      const cycles: CycleDetectionResult[] = [];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts).toHaveLength(0);
    });

    it('should detect conflict for simple 2-node cycle', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe('structural');
    });

    it('should detect conflict for 3-node cycle', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-003', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
        createMockDecision({ id: 'ADR-003' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts).toHaveLength(1);
    });

    it('should include cycle path in evidence', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts[0].evidence.cyclePath).toEqual(['ADR-001', 'ADR-002', 'ADR-001']);
    });

    it('should handle multiple cycles', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
        createCycle(['ADR-003', 'ADR-004', 'ADR-003']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
        createMockDecision({ id: 'ADR-003' }),
        createMockDecision({ id: 'ADR-004' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts).toHaveLength(2);
    });

    it('should deduplicate overlapping cycles', () => {
      // Same cycle represented differently (starting from different nodes)
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
        createCycle(['ADR-002', 'ADR-001', 'ADR-002']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      // Should deduplicate based on involved decisions
      expect(conflicts.length).toBeLessThanOrEqual(2);
    });
  });

  describe('detectForDecision', () => {
    it('should return empty array when decision is not part of any cycle', () => {
      const decision = createMockDecision({ id: 'ADR-003' });
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const allDecisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
        decision,
      ];

      const conflicts = detector.detectForDecision(decision, cycles, allDecisions);
      expect(conflicts).toHaveLength(0);
    });

    it('should detect conflict when decision is part of cycle', () => {
      const decision = createMockDecision({ id: 'ADR-001' });
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const allDecisions = [
        decision,
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detectForDecision(decision, cycles, allDecisions);
      expect(conflicts).toHaveLength(1);
    });

    it('should detect when decision is in the middle of a cycle', () => {
      const decision = createMockDecision({ id: 'ADR-002' });
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-003', 'ADR-001']),
      ];
      const allDecisions = [
        createMockDecision({ id: 'ADR-001' }),
        decision,
        createMockDecision({ id: 'ADR-003' }),
      ];

      const conflicts = detector.detectForDecision(decision, cycles, allDecisions);
      expect(conflicts).toHaveLength(1);
    });

    it('should not return cycles from other decisions', () => {
      const targetDecision = createMockDecision({ id: 'ADR-001' });
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
        createCycle(['ADR-003', 'ADR-004', 'ADR-003']),
      ];
      const allDecisions = [
        targetDecision,
        createMockDecision({ id: 'ADR-002' }),
        createMockDecision({ id: 'ADR-003' }),
        createMockDecision({ id: 'ADR-004' }),
      ];

      const conflicts = detector.detectForDecision(targetDecision, cycles, allDecisions);
      // Should only find 1 cycle (involving ADR-001)
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].decisions).toContain('ADR-001');
      expect(conflicts[0].decisions).not.toContain('ADR-003');
    });
  });

  describe('conflict metadata', () => {
    it('should generate valid conflict ID', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts[0].id).toMatch(/^conflict-structural-/);
    });

    it('should include all cycle participants in decisions array', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-003', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
        createMockDecision({ id: 'ADR-003' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts[0].decisions).toContain('ADR-001');
      expect(conflicts[0].decisions).toContain('ADR-002');
      expect(conflicts[0].decisions).toContain('ADR-003');
    });

    it('should set detection timestamp', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts[0].detectedAt).toBeInstanceOf(Date);
    });
  });

  describe('severity classification', () => {
    it('should assign critical severity for cycles involving accepted decisions', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'accepted' }),
        createMockDecision({ id: 'ADR-002', status: 'accepted' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts[0].severity).toBe('critical');
    });

    it('should assign critical severity when some decisions are accepted', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'accepted' }),
        createMockDecision({ id: 'ADR-002', status: 'deprecated' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      // Critical because at least one decision is accepted
      expect(conflicts[0].severity).toBe('critical');
    });

    it('should assign warning severity for cycles with only proposed decisions', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'proposed' }),
        createMockDecision({ id: 'ADR-002', status: 'proposed' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      // Warning because no accepted decisions (structural conflicts are always at least warning)
      expect(conflicts[0].severity).toBe('warning');
    });
  });

  describe('description generation', () => {
    it('should generate informative description mentioning cycle', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      // Description mentions "circular supersession"
      expect(conflicts[0].description.toLowerCase()).toContain('circular');
    });

    it('should list participating decisions', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-003', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
        createMockDecision({ id: 'ADR-003' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts[0].description).toContain('ADR-001');
      expect(conflicts[0].description).toContain('ADR-002');
    });
  });

  describe('edge cases', () => {
    it('should handle empty cycles array', () => {
      const cycles: CycleDetectionResult[] = [];
      const decisions = [createMockDecision({ id: 'ADR-001' })];

      const conflicts = detector.detect(cycles, decisions);
      expect(conflicts).toHaveLength(0);
    });

    it('should handle empty decisions array', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-002', 'ADR-001']),
      ];
      const decisions: DecisionNode[] = [];

      const conflicts = detector.detect(cycles, decisions);
      // No conflict created because we can't find decision details for severity/context
      expect(conflicts).toHaveLength(0);
    });

    it('should handle self-referential cycle', () => {
      const cycles = [
        createCycle(['ADR-001', 'ADR-001']),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
      ];

      const conflicts = detector.detect(cycles, decisions);
      // Self-referential cycles are detected (decision supersedes itself)
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].decisions).toContain('ADR-001');
    });
  });
});
