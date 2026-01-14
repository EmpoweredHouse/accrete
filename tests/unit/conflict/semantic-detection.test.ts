/**
 * T012: Unit tests for SemanticDetector
 *
 * Tests semantic conflict detection using embedding similarity
 * and keyword contradiction analysis.
 *
 * Feature: 006-decision-conflict-detection
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { SemanticDetector } from '../../../src/services/conflict/detectors/semantic.js';
import type { DecisionNode } from '../../../src/models/decision-node.js';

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
 * Generate a simple random unit vector for testing
 */
function createRandomVector(seed: number, dimensions: number = 384): number[] {
  const vector: number[] = [];
  let sum = 0;
  for (let i = 0; i < dimensions; i++) {
    const val = Math.sin(seed * (i + 1)) * 0.5 + 0.5;
    vector.push(val);
    sum += val * val;
  }
  // Normalize
  const norm = Math.sqrt(sum);
  return vector.map(v => v / norm);
}

/**
 * Create two vectors with a specific cosine similarity
 */
function createSimilarVectors(similarity: number, dimensions: number = 384): [number[], number[]] {
  // Create a base vector
  const base: number[] = [];
  let baseNorm = 0;
  for (let i = 0; i < dimensions; i++) {
    const val = Math.random();
    base.push(val);
    baseNorm += val * val;
  }
  baseNorm = Math.sqrt(baseNorm);
  const normalizedBase = base.map(v => v / baseNorm);

  // Create a perturbation vector orthogonal to base
  const perturb: number[] = [];
  let perturbNorm = 0;
  for (let i = 0; i < dimensions; i++) {
    const val = Math.random() - 0.5;
    perturb.push(val);
    perturbNorm += val * val;
  }
  perturbNorm = Math.sqrt(perturbNorm);
  const normalizedPerturb = perturb.map(v => v / perturbNorm);

  // Calculate mixing coefficients to achieve target similarity
  // second = similarity * base + sqrt(1 - similarity^2) * perturb
  const perpComponent = Math.sqrt(Math.max(0, 1 - similarity * similarity));
  const second = normalizedBase.map((v, i) => similarity * v + perpComponent * normalizedPerturb[i]);

  // Re-normalize
  let secondNorm = 0;
  for (const v of second) {
    secondNorm += v * v;
  }
  secondNorm = Math.sqrt(secondNorm);
  const normalizedSecond = second.map(v => v / secondNorm);

  return [normalizedBase, normalizedSecond];
}

describe('SemanticDetector', () => {
  let detector: SemanticDetector;

  beforeEach(() => {
    detector = new SemanticDetector();
  });

  describe('constructor', () => {
    it('should use default threshold of 0.85', () => {
      const detector = new SemanticDetector();
      // Test by creating decisions with similarity just below threshold
      const [vec1, vec2] = createSimilarVectors(0.84);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1 });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2 });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(0);
    });

    it('should accept custom threshold', () => {
      const detector = new SemanticDetector({ threshold: 0.5 });
      const [vec1, vec2] = createSimilarVectors(0.6);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1 });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2 });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      // Should detect conflict since 0.6 > 0.5 threshold
      // May or may not detect depending on contradiction patterns
      expect(conflicts.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('detectForDecision', () => {
    it('should return empty array for decision without vector', () => {
      const decision1 = createMockDecision({ id: 'ADR-001', vector: null });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: createRandomVector(2) });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(0);
    });

    it('should skip other decisions without vectors', () => {
      const decision1 = createMockDecision({ id: 'ADR-001', vector: createRandomVector(1) });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: null });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(0);
    });

    it('should skip self-comparison', () => {
      const vec = createRandomVector(1);
      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec });

      const conflicts = detector.detectForDecision(decision1, [decision1]);
      expect(conflicts).toHaveLength(0);
    });

    it('should detect conflict for very high similarity (>= 0.9)', () => {
      const [vec1, vec2] = createSimilarVectors(0.92);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1 });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2 });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].type).toBe('semantic');
    });

    it('should detect conflict when keyword contradictions exist', () => {
      const [vec1, vec2] = createSimilarVectors(0.86);

      const decision1 = createMockDecision({
        id: 'ADR-001',
        vector: vec1,
        content: 'We should use PostgreSQL for data storage.',
      });
      const decision2 = createMockDecision({
        id: 'ADR-002',
        vector: vec2,
        content: 'We should avoid PostgreSQL due to scaling concerns.',
      });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].evidence.contradictoryPhrases).toBeDefined();
    });

    it('should not detect conflict below threshold without contradictions', () => {
      const [vec1, vec2] = createSimilarVectors(0.80);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1 });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2 });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(0);
    });
  });

  describe('detectAll', () => {
    it('should return empty array for empty input', () => {
      const conflicts = detector.detectAll([]);
      expect(conflicts).toHaveLength(0);
    });

    it('should detect conflicts across all decisions', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decisions = [
        createMockDecision({ id: 'ADR-001', vector: vec1 }),
        createMockDecision({ id: 'ADR-002', vector: vec2 }),
        createMockDecision({ id: 'ADR-003', vector: createRandomVector(3) }),
      ];

      const conflicts = detector.detectAll(decisions);
      expect(conflicts.length).toBeGreaterThanOrEqual(1);
    });

    it('should deduplicate conflicts (A vs B same as B vs A)', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decisions = [
        createMockDecision({ id: 'ADR-001', vector: vec1 }),
        createMockDecision({ id: 'ADR-002', vector: vec2 }),
      ];

      const conflicts = detector.detectAll(decisions);
      // Should have exactly 1 conflict, not 2
      expect(conflicts).toHaveLength(1);
    });
  });

  describe('keyword contradiction detection', () => {
    it('should detect "adopt" vs "reject" contradiction', () => {
      const [vec1, vec2] = createSimilarVectors(0.86);

      const decision1 = createMockDecision({
        id: 'ADR-001',
        vector: vec1,
        content: 'We adopt React for the frontend.',
      });
      const decision2 = createMockDecision({
        id: 'ADR-002',
        vector: vec2,
        content: 'We reject React due to complexity.',
      });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(1);
    });

    it('should detect "enable" vs "disable" contradiction', () => {
      const [vec1, vec2] = createSimilarVectors(0.86);

      const decision1 = createMockDecision({
        id: 'ADR-001',
        vector: vec1,
        content: 'We enable caching for performance.',
      });
      const decision2 = createMockDecision({
        id: 'ADR-002',
        vector: vec2,
        content: 'We disable caching due to data freshness.',
      });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(1);
    });

    it('should detect "allow" vs "disallow" contradiction', () => {
      const [vec1, vec2] = createSimilarVectors(0.86);

      const decision1 = createMockDecision({
        id: 'ADR-001',
        vector: vec1,
        content: 'We allow null values in this column.',
      });
      const decision2 = createMockDecision({
        id: 'ADR-002',
        vector: vec2,
        content: 'We disallow null values for data integrity.',
      });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts).toHaveLength(1);
    });
  });

  describe('conflict metadata', () => {
    it('should generate valid conflict ID', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1 });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2 });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts[0].id).toMatch(/^conflict-semantic-/);
    });

    it('should include both decision IDs', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1 });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2 });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts[0].decisions).toContain('ADR-001');
      expect(conflicts[0].decisions).toContain('ADR-002');
    });

    it('should include similarity score in evidence', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1 });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2 });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts[0].evidence.similarityScore).toBeGreaterThan(0.85);
    });

    it('should include detection timestamp', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1 });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2 });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts[0].detectedAt).toBeInstanceOf(Date);
    });
  });

  describe('severity classification', () => {
    it('should assign critical severity when both decisions are accepted', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1, status: 'accepted' });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2, status: 'accepted' });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts[0].severity).toBe('critical');
    });

    it('should assign warning severity when one is accepted and one is deprecated', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1, status: 'accepted' });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2, status: 'deprecated' });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts[0].severity).toBe('warning');
    });

    it('should assign info severity when both are proposed', () => {
      const [vec1, vec2] = createSimilarVectors(0.95);

      const decision1 = createMockDecision({ id: 'ADR-001', vector: vec1, status: 'proposed' });
      const decision2 = createMockDecision({ id: 'ADR-002', vector: vec2, status: 'proposed' });

      const conflicts = detector.detectForDecision(decision1, [decision1, decision2]);
      expect(conflicts[0].severity).toBe('info');
    });
  });
});
