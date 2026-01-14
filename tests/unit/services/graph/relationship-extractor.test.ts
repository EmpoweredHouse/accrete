/**
 * T013: Unit tests for RelationshipExtractor service
 *
 * Tests relationship extraction from decision record content.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { DecisionRecord } from '../../../../src/models/decision-record.js';
import type { Relationship } from '../../../../src/models/relationship.js';

// Dynamic import for the module under test
const importModule = async () => {
  return import('../../../../src/services/graph/relationship-extractor.js');
};

/**
 * Helper to create a mock decision record
 */
function createMockDecision(overrides: Partial<DecisionRecord> = {}): DecisionRecord {
  return {
    id: 'ADR-001',
    path: '.decisions/adr/001-test-decision.md',
    type: 'adr',
    title: 'Test Decision',
    status: 'accepted',
    date: '2025-01-12',
    authors: ['Test Author'],
    tags: ['test'],
    content: '',
    ...overrides,
  };
}

describe('RelationshipExtractor', () => {
  describe('extractFromDecision', () => {
    it('should return empty array for decision with no relationships', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        content: 'This is a simple decision with no references.',
      });

      const relationships = extractor.extractFromDecision(decision);

      expect(relationships).toEqual([]);
    });

    it('should extract all relationship types from a complex decision', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-005',
        type: 'adr',
        supersedes: 'ADR-001',
        content: `
# Decision

This builds on [PDR-002](../pdr/002-product-roadmap.md).

## Related Decisions

- [ADR-003](../adr/003-api-design.md) - API design
- [SDR-001](../sdr/001-strategy.md) - Strategy

## Content

More details here referencing [ADR-004](../adr/004-auth.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);

      expect(relationships.length).toBeGreaterThan(0);
      expect(relationships.some(r => r.type === 'SUPERSEDES')).toBe(true);
      expect(relationships.some(r => r.type === 'RELATES_TO')).toBe(true);
      expect(relationships.some(r => r.type === 'REFERENCES')).toBe(true);
    });
  });

  describe('extractSupersedes (T015)', () => {
    it('should extract SUPERSEDES from supersedes frontmatter field', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-002',
        supersedes: 'ADR-001',
        content: '',
      });

      const relationships = extractor.extractFromDecision(decision);

      expect(relationships).toContainEqual({
        type: 'SUPERSEDES',
        from: 'ADR-002',
        to: 'ADR-001',
        source: 'frontmatter',
      });
    });

    it('should not create SUPERSEDES when field is empty', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-002',
        content: '',
      });

      const relationships = extractor.extractFromDecision(decision);
      const supersedes = relationships.filter(r => r.type === 'SUPERSEDES');

      expect(supersedes).toHaveLength(0);
    });

    it('should handle supersedes with lowercase id', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-002',
        supersedes: 'adr-001',
        content: '',
      });

      const relationships = extractor.extractFromDecision(decision);

      expect(relationships).toContainEqual({
        type: 'SUPERSEDES',
        from: 'ADR-002',
        to: 'ADR-001',
        source: 'frontmatter',
      });
    });
  });

  describe('extractRelatesTo (T016)', () => {
    it('should extract RELATES_TO from Related Decisions section', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
## Related Decisions

- [ADR-002](../adr/002-auth.md) - Authentication design
- [PDR-001](../pdr/001-roadmap.md) - Product roadmap
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const relatesTo = relationships.filter(r => r.type === 'RELATES_TO');

      expect(relatesTo).toHaveLength(2);
      expect(relatesTo).toContainEqual({
        type: 'RELATES_TO',
        from: 'ADR-001',
        to: 'ADR-002',
        source: 'related_section',
      });
      expect(relatesTo).toContainEqual({
        type: 'RELATES_TO',
        from: 'ADR-001',
        to: 'PDR-001',
        source: 'related_section',
      });
    });

    it('should handle alternative Related Decisions header formats', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
### Related Decisions

- [ADR-002](path.md)
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const relatesTo = relationships.filter(r => r.type === 'RELATES_TO');

      expect(relatesTo).toHaveLength(1);
      expect(relatesTo[0].to).toBe('ADR-002');
    });

    it('should stop at next section header', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
## Related Decisions

- [ADR-002](path.md)

## Implementation

Some content referencing [ADR-003](path.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const relatesTo = relationships.filter(r => r.type === 'RELATES_TO');
      const references = relationships.filter(r => r.type === 'REFERENCES');

      expect(relatesTo).toHaveLength(1);
      expect(relatesTo[0].to).toBe('ADR-002');
      // ADR-003 should be a reference, not relates_to
      expect(references.some(r => r.to === 'ADR-003')).toBe(true);
    });
  });

  describe('extractReferences (T017)', () => {
    it('should extract REFERENCES from inline markdown links', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
## Context

This decision builds on [ADR-002](../adr/002-auth.md) and references [PDR-001](../pdr/001-roadmap.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const references = relationships.filter(r => r.type === 'REFERENCES');

      expect(references).toHaveLength(2);
      expect(references).toContainEqual({
        type: 'REFERENCES',
        from: 'ADR-001',
        to: 'ADR-002',
        source: 'content',
      });
      expect(references).toContainEqual({
        type: 'REFERENCES',
        from: 'ADR-001',
        to: 'PDR-001',
        source: 'content',
      });
    });

    it('should not duplicate references from Related Decisions section', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
## Related Decisions

- [ADR-002](path.md)

## Context

As mentioned in [ADR-002](path.md), we need...
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const relatesTo = relationships.filter(r => r.type === 'RELATES_TO' && r.to === 'ADR-002');
      const references = relationships.filter(r => r.type === 'REFERENCES' && r.to === 'ADR-002');

      // Should have RELATES_TO (from section) but not duplicate REFERENCES
      expect(relatesTo).toHaveLength(1);
      // The content reference is still captured as REFERENCES
      expect(references).toHaveLength(1);
    });

    it('should handle decision IDs in link text only', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
See [ADR-002](./decisions/adr-002.md) for details.
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const references = relationships.filter(r => r.type === 'REFERENCES');

      expect(references).toHaveLength(1);
      expect(references[0].to).toBe('ADR-002');
    });

    it('should extract ID from link text even with descriptive text', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
See [ADR-002 - the auth decision](../adr/002-auth.md) for details.
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const references = relationships.filter(r => r.type === 'REFERENCES');

      // Should find ADR-002 from link text
      expect(references).toHaveLength(1);
      expect(references[0].to).toBe('ADR-002');
    });
  });

  describe('extractEnables (T018)', () => {
    it('should infer ENABLES when ADR references PDR', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        type: 'adr',
        content: `
This implements [PDR-001](../pdr/001-roadmap.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const enables = relationships.filter(r => r.type === 'ENABLES');

      expect(enables).toHaveLength(1);
      expect(enables[0]).toEqual({
        type: 'ENABLES',
        from: 'PDR-001',
        to: 'ADR-001',
        source: 'content',
      });
    });

    it('should infer ENABLES when PDR references SDR', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'PDR-001',
        type: 'pdr',
        content: `
This implements [SDR-001](../sdr/001-strategy.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const enables = relationships.filter(r => r.type === 'ENABLES');

      expect(enables).toHaveLength(1);
      expect(enables[0]).toEqual({
        type: 'ENABLES',
        from: 'SDR-001',
        to: 'PDR-001',
        source: 'content',
      });
    });

    it('should infer ENABLES when ADR references SDR (2 levels)', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        type: 'adr',
        content: `
This aligns with [SDR-001](../sdr/001-strategy.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const enables = relationships.filter(r => r.type === 'ENABLES');

      expect(enables).toHaveLength(1);
      expect(enables[0]).toEqual({
        type: 'ENABLES',
        from: 'SDR-001',
        to: 'ADR-001',
        source: 'content',
      });
    });

    it('should not create ENABLES for same-type references', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        type: 'adr',
        content: `
This relates to [ADR-002](../adr/002-auth.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const enables = relationships.filter(r => r.type === 'ENABLES');

      expect(enables).toHaveLength(0);
    });

    it('should not create ENABLES for lower-to-higher references (PDR referencing ADR)', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'PDR-001',
        type: 'pdr',
        content: `
See implementation details in [ADR-001](../adr/001-details.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const enables = relationships.filter(r => r.type === 'ENABLES');

      // PDR (higher) cannot be enabled by ADR (lower)
      expect(enables).toHaveLength(0);
    });
  });

  describe('detectDanglingReferences (T019)', () => {
    it('should identify references to non-existent decisions', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
See [ADR-999](../adr/999-nonexistent.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const knownIds = new Set(['ADR-001', 'ADR-002']);

      const dangling = extractor.findDanglingReferences(relationships, knownIds);

      expect(dangling).toHaveLength(1);
      expect(dangling[0].to).toBe('ADR-999');
    });

    it('should return empty for valid references', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
See [ADR-002](../adr/002-auth.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const knownIds = new Set(['ADR-001', 'ADR-002']);

      const dangling = extractor.findDanglingReferences(relationships, knownIds);

      expect(dangling).toHaveLength(0);
    });
  });

  describe('extractAll', () => {
    it('should extract relationships from multiple decisions', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decisions = [
        createMockDecision({
          id: 'ADR-001',
          content: '[ADR-002](path.md)',
        }),
        createMockDecision({
          id: 'ADR-002',
          supersedes: 'ADR-001',
          content: '',
        }),
      ];

      const relationships = extractor.extractAll(decisions);

      expect(relationships.length).toBeGreaterThanOrEqual(2);
    });

    it('should deduplicate relationships', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decisions = [
        createMockDecision({
          id: 'ADR-001',
          content: `
[ADR-002](path.md) and again [ADR-002](other-path.md).
          `,
        }),
      ];

      const relationships = extractor.extractAll(decisions);
      const toAdr002 = relationships.filter(
        r => r.from === 'ADR-001' && r.to === 'ADR-002' && r.type === 'REFERENCES'
      );

      expect(toAdr002).toHaveLength(1);
    });
  });

  describe('edge cases', () => {
    it('should handle empty content', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: '',
      });

      const relationships = extractor.extractFromDecision(decision);

      expect(relationships).toEqual([]);
    });

    it('should handle malformed markdown links', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
[incomplete link
[](empty-text.md)
[no-url]
        `,
      });

      const relationships = extractor.extractFromDecision(decision);

      expect(relationships).toEqual([]);
    });

    it('should normalize decision IDs to uppercase', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
See [adr-002](path.md) and [Pdr-001](other.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);

      expect(relationships.some(r => r.to === 'ADR-002')).toBe(true);
      expect(relationships.some(r => r.to === 'PDR-001')).toBe(true);
    });

    it('should ignore non-decision links', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
See [Google](https://google.com) and [the docs](./README.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);

      expect(relationships).toEqual([]);
    });

    it('should handle decision IDs with different digit counts', async () => {
      const { RelationshipExtractor } = await importModule();
      const extractor = new RelationshipExtractor();

      const decision = createMockDecision({
        id: 'ADR-001',
        content: `
See [ADR-2](path.md), [ADR-12](path.md), [ADR-123](path.md).
        `,
      });

      const relationships = extractor.extractFromDecision(decision);
      const references = relationships.filter(r => r.type === 'REFERENCES');

      expect(references).toHaveLength(3);
      // All should be normalized to 3-digit format
      expect(references.some(r => r.to === 'ADR-002')).toBe(true);
      expect(references.some(r => r.to === 'ADR-012')).toBe(true);
      expect(references.some(r => r.to === 'ADR-123')).toBe(true);
    });
  });
});
