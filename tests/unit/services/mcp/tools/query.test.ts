/**
 * T054: Unit tests for accrete_query tool
 */

import { describe, it, expect, vi } from 'vitest';
import { AccreteQueryInputSchema } from '../../../../../src/services/mcp/tools/query.js';
import { formatSearchResults, textContent, successResult, errorResult } from '../../../../../src/services/mcp/tools/index.js';

// Mock logger
vi.mock('../../../../../src/utils/logger.js', () => ({
  mcpLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('accrete_query tool', () => {
  describe('AccreteQueryInputSchema', () => {
    it('should accept valid query input', () => {
      const input = { query: 'authentication' };
      const result = AccreteQueryInputSchema.parse(input);
      expect(result.query).toBe('authentication');
      expect(result.limit).toBe(5); // default
    });

    it('should accept query with type filter', () => {
      const input = { query: 'database', type: 'adr' as const };
      const result = AccreteQueryInputSchema.parse(input);
      expect(result.type).toBe('adr');
    });

    it('should accept query with custom limit', () => {
      const input = { query: 'api', limit: 10 };
      const result = AccreteQueryInputSchema.parse(input);
      expect(result.limit).toBe(10);
    });

    it('should reject empty query', () => {
      expect(() => AccreteQueryInputSchema.parse({ query: '' })).toThrow();
    });

    it('should reject query over 500 characters', () => {
      const longQuery = 'a'.repeat(501);
      expect(() => AccreteQueryInputSchema.parse({ query: longQuery })).toThrow();
    });

    it('should reject invalid type', () => {
      expect(() => AccreteQueryInputSchema.parse({ query: 'test', type: 'invalid' })).toThrow();
    });

    it('should accept all valid types', () => {
      expect(AccreteQueryInputSchema.parse({ query: 'test', type: 'adr' }).type).toBe('adr');
      expect(AccreteQueryInputSchema.parse({ query: 'test', type: 'pdr' }).type).toBe('pdr');
      expect(AccreteQueryInputSchema.parse({ query: 'test', type: 'sdr' }).type).toBe('sdr');
    });

    it('should reject limit below 1', () => {
      expect(() => AccreteQueryInputSchema.parse({ query: 'test', limit: 0 })).toThrow();
    });

    it('should reject limit above 50', () => {
      expect(() => AccreteQueryInputSchema.parse({ query: 'test', limit: 51 })).toThrow();
    });

    it('should accept boundary limit values', () => {
      expect(AccreteQueryInputSchema.parse({ query: 'test', limit: 1 }).limit).toBe(1);
      expect(AccreteQueryInputSchema.parse({ query: 'test', limit: 50 }).limit).toBe(50);
    });
  });

  describe('formatSearchResults helper', () => {
    it('should format empty results', () => {
      const result = formatSearchResults('test query', []);
      expect(result).toContain('No decisions found');
      expect(result).toContain('test query');
    });

    it('should format results with score', () => {
      const results = [
        { id: 'ADR-001', title: 'Test Decision', score: 0.85, status: 'accepted' },
      ];
      const formatted = formatSearchResults('query', results);
      expect(formatted).toContain('ADR-001');
      expect(formatted).toContain('Test Decision');
      expect(formatted).toContain('85%');
    });

    it('should include snippet when provided', () => {
      const results = [
        { id: 'ADR-001', title: 'Test', score: 0.5, snippet: 'This is a snippet' },
      ];
      const formatted = formatSearchResults('query', results);
      expect(formatted).toContain('This is a snippet');
    });

    it('should include relationships when provided', () => {
      const results = [
        {
          id: 'ADR-001',
          title: 'Test',
          score: 0.5,
          relationships: [
            { type: 'supersedes', targetId: 'ADR-000' },
          ],
        },
      ];
      const formatted = formatSearchResults('query', results);
      expect(formatted).toContain('Relationships');
      expect(formatted).toContain('ADR-000');
    });
  });

  describe('tool helpers', () => {
    it('textContent should create text content item', () => {
      const item = textContent('Hello world');
      expect(item.type).toBe('text');
      expect(item.text).toBe('Hello world');
    });

    it('successResult should create success result', () => {
      const result = successResult('Operation completed');
      expect(result.content[0].text).toBe('Operation completed');
      expect(result.isError).toBeUndefined();
    });

    it('successResult should include structured content', () => {
      const result = successResult('Done', { key: 'value' });
      expect(result.structuredContent).toEqual({ key: 'value' });
    });

    it('errorResult should create error result', () => {
      const result = errorResult('Something went wrong');
      expect(result.content[0].text).toContain('Error');
      expect(result.content[0].text).toContain('Something went wrong');
      expect(result.isError).toBe(true);
    });
  });
});
