/**
 * T013: Unit tests for StatusDetector
 *
 * Tests status conflict detection for references to deprecated
 * or superseded decisions.
 *
 * Feature: 006-decision-conflict-detection
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { StatusDetector } from '../../../src/services/conflict/detectors/status.js';
import type { DecisionNode } from '../../../src/models/decision-node.js';
import type { DeprecatedReferenceResult } from '../../../src/services/conflict/conflict-queries.js';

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
 * Helper to create a deprecated reference result
 */
function createDeprecatedRef(overrides: Partial<DeprecatedReferenceResult> = {}): DeprecatedReferenceResult {
  return {
    referencingDecision: 'ADR-002',
    referencedDecision: 'ADR-001',
    referencedStatus: 'deprecated',
    supersedingDecision: undefined,
    ...overrides,
  };
}

describe('StatusDetector', () => {
  let detector: StatusDetector;

  beforeEach(() => {
    detector = new StatusDetector();
  });

  describe('detect', () => {
    it('should return empty array when no deprecated references exist', () => {
      const deprecatedRefs: DeprecatedReferenceResult[] = [];
      const decisions = [
        createMockDecision({ id: 'ADR-001' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts).toHaveLength(0);
    });

    it('should detect conflict when referencing deprecated decision', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
          referencedStatus: 'deprecated',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002', status: 'accepted' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe('status');
    });

    it('should detect conflict when referencing superseded decision', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-003',
          referencedDecision: 'ADR-001',
          referencedStatus: 'superseded',
          supersedingDecision: 'ADR-002',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'superseded' }),
        createMockDecision({ id: 'ADR-002', status: 'accepted' }),
        createMockDecision({ id: 'ADR-003', status: 'accepted' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].evidence.supersedingDecision).toBe('ADR-002');
    });

    it('should include referenced status in evidence', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
          referencedStatus: 'deprecated',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002', status: 'accepted' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts[0].evidence.referencedStatus).toBe('deprecated');
    });

    it('should handle multiple deprecated references', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-003',
          referencedDecision: 'ADR-001',
        }),
        createDeprecatedRef({
          referencingDecision: 'ADR-003',
          referencedDecision: 'ADR-002',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-003', status: 'accepted' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts).toHaveLength(2);
    });
  });

  describe('detectForDecision', () => {
    it('should return empty array when decision has no deprecated references', () => {
      const decision = createMockDecision({ id: 'ADR-002' });
      const deprecatedRefs: DeprecatedReferenceResult[] = [];
      const allDecisions = [
        createMockDecision({ id: 'ADR-001' }),
        decision,
      ];

      const conflicts = detector.detectForDecision(decision, deprecatedRefs, allDecisions);
      expect(conflicts).toHaveLength(0);
    });

    it('should detect conflicts only for the target decision', () => {
      const targetDecision = createMockDecision({ id: 'ADR-002' });
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
        }),
        createDeprecatedRef({
          referencingDecision: 'ADR-003',
          referencedDecision: 'ADR-001',
        }),
      ];
      const allDecisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        targetDecision,
        createMockDecision({ id: 'ADR-003' }),
      ];

      const conflicts = detector.detectForDecision(targetDecision, deprecatedRefs, allDecisions);
      // Should only find 1 conflict (for ADR-002), not 2
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].primaryDecision).toBe('ADR-002');
    });

    it('should detect when target references a deprecated decision', () => {
      const targetDecision = createMockDecision({ id: 'ADR-002' });
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
          referencedStatus: 'deprecated',
        }),
      ];
      const allDecisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        targetDecision,
      ];

      const conflicts = detector.detectForDecision(targetDecision, deprecatedRefs, allDecisions);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].secondaryDecision).toBe('ADR-001');
    });
  });

  describe('conflict metadata', () => {
    it('should generate valid conflict ID', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts[0].id).toMatch(/^conflict-status-/);
    });

    it('should include both decision IDs in decisions array', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts[0].decisions).toContain('ADR-001');
      expect(conflicts[0].decisions).toContain('ADR-002');
    });

    it('should set primary decision as the referrer', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts[0].primaryDecision).toBe('ADR-002');
      expect(conflicts[0].secondaryDecision).toBe('ADR-001');
    });
  });

  describe('severity classification', () => {
    it('should assign warning when referring decision is accepted', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002', status: 'accepted' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts[0].severity).toBe('warning');
    });

    it('should assign info when referring decision is proposed', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002', status: 'proposed' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts[0].severity).toBe('info');
    });
  });

  describe('description generation', () => {
    it('should generate informative description for deprecated reference', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-002',
          referencedDecision: 'ADR-001',
          referencedStatus: 'deprecated',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'deprecated' }),
        createMockDecision({ id: 'ADR-002' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts[0].description).toContain('ADR-002');
      expect(conflicts[0].description).toContain('ADR-001');
      expect(conflicts[0].description).toContain('deprecated');
    });

    it('should mention superseding decision when available', () => {
      const deprecatedRefs = [
        createDeprecatedRef({
          referencingDecision: 'ADR-003',
          referencedDecision: 'ADR-001',
          referencedStatus: 'superseded',
          supersedingDecision: 'ADR-002',
        }),
      ];
      const decisions = [
        createMockDecision({ id: 'ADR-001', status: 'superseded' }),
        createMockDecision({ id: 'ADR-002' }),
        createMockDecision({ id: 'ADR-003' }),
      ];

      const conflicts = detector.detect(deprecatedRefs, decisions);
      expect(conflicts[0].description).toContain('ADR-002');
    });
  });
});
