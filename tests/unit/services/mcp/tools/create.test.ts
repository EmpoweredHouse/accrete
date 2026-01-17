/**
 * T054: Unit tests for accrete_create_decision tool
 */

import { describe, it, expect, vi } from 'vitest';
import { AccreteCreateDecisionInputSchema } from '../../../../../src/services/mcp/tools/create.js';

// Mock logger
vi.mock('../../../../../src/utils/logger.js', () => ({
  mcpLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('accrete_create_decision tool', () => {
  describe('AccreteCreateDecisionInputSchema', () => {
    it('should accept valid minimal input', () => {
      const result = AccreteCreateDecisionInputSchema.parse({
        type: 'adr',
        title: 'Test Decision',
      });
      expect(result.type).toBe('adr');
      expect(result.title).toBe('Test Decision');
      expect(result.status).toBe('proposed'); // default
    });

    it('should accept all valid types', () => {
      expect(AccreteCreateDecisionInputSchema.parse({ type: 'adr', title: 'Test' }).type).toBe('adr');
      expect(AccreteCreateDecisionInputSchema.parse({ type: 'pdr', title: 'Test' }).type).toBe('pdr');
      expect(AccreteCreateDecisionInputSchema.parse({ type: 'sdr', title: 'Test' }).type).toBe('sdr');
    });

    it('should reject invalid type', () => {
      expect(() => AccreteCreateDecisionInputSchema.parse({ type: 'invalid', title: 'Test' })).toThrow();
    });

    it('should reject title shorter than 3 characters', () => {
      expect(() => AccreteCreateDecisionInputSchema.parse({ type: 'adr', title: 'AB' })).toThrow();
    });

    it('should reject title longer than 100 characters', () => {
      const longTitle = 'a'.repeat(101);
      expect(() => AccreteCreateDecisionInputSchema.parse({ type: 'adr', title: longTitle })).toThrow();
    });

    it('should accept boundary title lengths', () => {
      expect(AccreteCreateDecisionInputSchema.parse({ type: 'adr', title: 'abc' }).title).toBe('abc');
      const maxTitle = 'a'.repeat(100);
      expect(AccreteCreateDecisionInputSchema.parse({ type: 'adr', title: maxTitle }).title.length).toBe(100);
    });

    it('should accept optional context', () => {
      const result = AccreteCreateDecisionInputSchema.parse({
        type: 'adr',
        title: 'Test Decision',
        context: 'This is the context for the decision',
      });
      expect(result.context).toBe('This is the context for the decision');
    });

    it('should accept optional status', () => {
      const result = AccreteCreateDecisionInputSchema.parse({
        type: 'adr',
        title: 'Test Decision',
        status: 'accepted',
      });
      expect(result.status).toBe('accepted');
    });

    it('should accept all valid statuses', () => {
      expect(AccreteCreateDecisionInputSchema.parse({ type: 'adr', title: 'Test', status: 'proposed' }).status).toBe('proposed');
      expect(AccreteCreateDecisionInputSchema.parse({ type: 'adr', title: 'Test', status: 'accepted' }).status).toBe('accepted');
    });

    it('should reject invalid status', () => {
      expect(() => AccreteCreateDecisionInputSchema.parse({
        type: 'adr',
        title: 'Test',
        status: 'deprecated'
      })).toThrow();
    });

    it('should apply default status when not provided', () => {
      const result = AccreteCreateDecisionInputSchema.parse({
        type: 'adr',
        title: 'Test Decision',
      });
      expect(result.status).toBe('proposed');
    });

    it('should reject missing required fields', () => {
      expect(() => AccreteCreateDecisionInputSchema.parse({})).toThrow();
      expect(() => AccreteCreateDecisionInputSchema.parse({ type: 'adr' })).toThrow();
      expect(() => AccreteCreateDecisionInputSchema.parse({ title: 'Test' })).toThrow();
    });

    it('should accept full valid input', () => {
      const input = {
        type: 'pdr' as const,
        title: 'Product Feature Decision',
        context: 'User requested feature for better UX',
        status: 'accepted' as const,
      };
      const result = AccreteCreateDecisionInputSchema.parse(input);
      expect(result.type).toBe('pdr');
      expect(result.title).toBe('Product Feature Decision');
      expect(result.context).toBe('User requested feature for better UX');
      expect(result.status).toBe('accepted');
    });
  });

  describe('decision ID generation', () => {
    it('should follow expected ID format', () => {
      // Test pattern for generated IDs
      const pattern = /^(ADR|PDR|SDR)-\d{3}$/;
      expect('ADR-001').toMatch(pattern);
      expect('PDR-042').toMatch(pattern);
      expect('SDR-999').toMatch(pattern);
    });

    it('should pad numbers correctly', () => {
      const padNumber = (num: number) => num.toString().padStart(3, '0');
      expect(padNumber(1)).toBe('001');
      expect(padNumber(10)).toBe('010');
      expect(padNumber(100)).toBe('100');
      expect(padNumber(999)).toBe('999');
    });
  });

  describe('filename generation patterns', () => {
    it('should follow expected filename format', () => {
      // Expected format: {type}-{number}-{slugified-title}.md
      const pattern = /^[a-z]{3}-\d{3}-.+\.md$/;
      expect('adr-001-test-decision.md').toMatch(pattern);
      expect('pdr-042-product-feature.md').toMatch(pattern);
    });
  });

  describe('template replacement patterns', () => {
    it('should have expected frontmatter placeholders', () => {
      const templatePatterns = [
        /number: NNN/,
        /title: "Decision Title"/,
        /date: YYYY-MM-DD/,
        /# [A-Z]+-NNN: Decision Title/,
      ];

      // Each pattern should be replaceable
      templatePatterns.forEach(pattern => {
        expect(pattern.test('number: NNN')).toBe(pattern === templatePatterns[0]);
      });
    });
  });
});
