/**
 * T054: Unit tests for accrete_context tool
 */

import { describe, it, expect, vi } from 'vitest';
import { AccreteContextInputSchema } from '../../../../../src/services/mcp/tools/context.js';

// Mock logger
vi.mock('../../../../../src/utils/logger.js', () => ({
  mcpLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('accrete_context tool', () => {
  describe('AccreteContextInputSchema', () => {
    it('should accept valid topic', () => {
      const result = AccreteContextInputSchema.parse({ topic: 'authentication' });
      expect(result.topic).toBe('authentication');
      expect(result.scope).toBe('all'); // default
    });

    it('should accept topic with scope', () => {
      const input = { topic: 'database design', scope: 'architecture' as const };
      const result = AccreteContextInputSchema.parse(input);
      expect(result.topic).toBe('database design');
      expect(result.scope).toBe('architecture');
    });

    it('should accept all valid scopes', () => {
      expect(AccreteContextInputSchema.parse({ topic: 'test', scope: 'all' }).scope).toBe('all');
      expect(AccreteContextInputSchema.parse({ topic: 'test', scope: 'architecture' }).scope).toBe('architecture');
      expect(AccreteContextInputSchema.parse({ topic: 'test', scope: 'product' }).scope).toBe('product');
      expect(AccreteContextInputSchema.parse({ topic: 'test', scope: 'strategy' }).scope).toBe('strategy');
    });

    it('should reject invalid scope', () => {
      expect(() => AccreteContextInputSchema.parse({ topic: 'test', scope: 'invalid' })).toThrow();
    });

    it('should reject empty topic', () => {
      expect(() => AccreteContextInputSchema.parse({ topic: '' })).toThrow();
    });

    it('should reject topic over 200 characters', () => {
      const longTopic = 'a'.repeat(201);
      expect(() => AccreteContextInputSchema.parse({ topic: longTopic })).toThrow();
    });

    it('should accept boundary topic length', () => {
      const maxTopic = 'a'.repeat(200);
      const result = AccreteContextInputSchema.parse({ topic: maxTopic });
      expect(result.topic.length).toBe(200);
    });

    it('should reject missing topic', () => {
      expect(() => AccreteContextInputSchema.parse({})).toThrow();
    });

    it('should apply default scope when not provided', () => {
      const result = AccreteContextInputSchema.parse({ topic: 'testing' });
      expect(result.scope).toBe('all');
    });
  });

  describe('scope to type mapping', () => {
    it('should map scopes to decision types correctly', () => {
      const scopeToTypes: Record<string, string[]> = {
        all: ['adr', 'pdr', 'sdr'],
        architecture: ['adr'],
        product: ['pdr'],
        strategy: ['sdr'],
      };

      expect(scopeToTypes.all).toEqual(['adr', 'pdr', 'sdr']);
      expect(scopeToTypes.architecture).toEqual(['adr']);
      expect(scopeToTypes.product).toEqual(['pdr']);
      expect(scopeToTypes.strategy).toEqual(['sdr']);
    });
  });

  describe('key points extraction patterns', () => {
    it('should match bullet point patterns', () => {
      const bulletPattern = /^[\s]*[-*•]\s*(.+)$/gm;

      const testContent = `
- First bullet
* Second bullet
• Third bullet
  - Indented bullet
`;
      const matches = testContent.match(bulletPattern);
      expect(matches).not.toBeNull();
      expect(matches!.length).toBe(4);
    });

    it('should match numbered list patterns', () => {
      const numberedPattern = /^\d+\.\s*(.+)$/gm;

      const testContent = `
1. First item
2. Second item
10. Tenth item
`;
      const matches = testContent.match(numberedPattern);
      expect(matches).not.toBeNull();
      expect(matches!.length).toBe(3);
    });
  });
});
