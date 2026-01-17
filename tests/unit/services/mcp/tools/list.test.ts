/**
 * T054: Unit tests for accrete_list_decisions tool
 */

import { describe, it, expect, vi } from 'vitest';
import { AccreteListDecisionsInputSchema } from '../../../../../src/services/mcp/tools/list.js';
import { formatDecisionTable } from '../../../../../src/services/mcp/tools/index.js';

// Mock logger
vi.mock('../../../../../src/utils/logger.js', () => ({
  mcpLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('accrete_list_decisions tool', () => {
  describe('AccreteListDecisionsInputSchema', () => {
    it('should accept empty input with defaults', () => {
      const result = AccreteListDecisionsInputSchema.parse({});
      expect(result.limit).toBe(20);
      expect(result.offset).toBe(0);
      expect(result.type).toBeUndefined();
      expect(result.status).toBeUndefined();
    });

    it('should accept type filter', () => {
      const input = { type: 'adr' as const };
      const result = AccreteListDecisionsInputSchema.parse(input);
      expect(result.type).toBe('adr');
    });

    it('should accept all valid types', () => {
      expect(AccreteListDecisionsInputSchema.parse({ type: 'adr' }).type).toBe('adr');
      expect(AccreteListDecisionsInputSchema.parse({ type: 'pdr' }).type).toBe('pdr');
      expect(AccreteListDecisionsInputSchema.parse({ type: 'sdr' }).type).toBe('sdr');
    });

    it('should reject invalid type', () => {
      expect(() => AccreteListDecisionsInputSchema.parse({ type: 'invalid' })).toThrow();
    });

    it('should accept status filter', () => {
      const input = { status: 'accepted' as const };
      const result = AccreteListDecisionsInputSchema.parse(input);
      expect(result.status).toBe('accepted');
    });

    it('should accept all valid statuses', () => {
      expect(AccreteListDecisionsInputSchema.parse({ status: 'proposed' }).status).toBe('proposed');
      expect(AccreteListDecisionsInputSchema.parse({ status: 'accepted' }).status).toBe('accepted');
      expect(AccreteListDecisionsInputSchema.parse({ status: 'deprecated' }).status).toBe('deprecated');
      expect(AccreteListDecisionsInputSchema.parse({ status: 'superseded' }).status).toBe('superseded');
    });

    it('should reject invalid status', () => {
      expect(() => AccreteListDecisionsInputSchema.parse({ status: 'invalid' })).toThrow();
    });

    it('should accept custom limit', () => {
      const result = AccreteListDecisionsInputSchema.parse({ limit: 50 });
      expect(result.limit).toBe(50);
    });

    it('should reject limit below 1', () => {
      expect(() => AccreteListDecisionsInputSchema.parse({ limit: 0 })).toThrow();
    });

    it('should reject limit above 100', () => {
      expect(() => AccreteListDecisionsInputSchema.parse({ limit: 101 })).toThrow();
    });

    it('should accept boundary limit values', () => {
      expect(AccreteListDecisionsInputSchema.parse({ limit: 1 }).limit).toBe(1);
      expect(AccreteListDecisionsInputSchema.parse({ limit: 100 }).limit).toBe(100);
    });

    it('should accept custom offset', () => {
      const result = AccreteListDecisionsInputSchema.parse({ offset: 10 });
      expect(result.offset).toBe(10);
    });

    it('should reject negative offset', () => {
      expect(() => AccreteListDecisionsInputSchema.parse({ offset: -1 })).toThrow();
    });

    it('should accept combined filters', () => {
      const input = {
        type: 'adr' as const,
        status: 'accepted' as const,
        limit: 10,
        offset: 5,
      };
      const result = AccreteListDecisionsInputSchema.parse(input);
      expect(result.type).toBe('adr');
      expect(result.status).toBe('accepted');
      expect(result.limit).toBe(10);
      expect(result.offset).toBe(5);
    });
  });

  describe('formatDecisionTable helper', () => {
    it('should handle empty array', () => {
      const result = formatDecisionTable([]);
      expect(result).toBe('No decisions found.');
    });

    it('should format single decision', () => {
      const decisions = [
        { id: 'ADR-001', title: 'Test Decision', type: 'adr', status: 'accepted', date: '2025-01-01' },
      ];
      const result = formatDecisionTable(decisions);
      expect(result).toContain('ADR-001');
      expect(result).toContain('Test Decision');
      expect(result).toContain('adr');
      expect(result).toContain('accepted');
      expect(result).toContain('2025-01-01');
    });

    it('should include table headers', () => {
      const decisions = [
        { id: 'ADR-001', title: 'Test', type: 'adr', status: 'accepted', date: '2025-01-01' },
      ];
      const result = formatDecisionTable(decisions);
      expect(result).toContain('| ID |');
      expect(result).toContain('| Title |');
      expect(result).toContain('| Type |');
      expect(result).toContain('| Status |');
      expect(result).toContain('| Date |');
    });

    it('should handle missing optional fields', () => {
      const decisions = [
        { id: 'ADR-001', title: 'Test' },
      ];
      const result = formatDecisionTable(decisions);
      expect(result).toContain('ADR-001');
      expect(result).toContain('Test');
      expect(result).toContain('-'); // placeholder for missing fields
    });

    it('should format multiple decisions', () => {
      const decisions = [
        { id: 'ADR-001', title: 'First', type: 'adr', status: 'accepted', date: '2025-01-01' },
        { id: 'ADR-002', title: 'Second', type: 'adr', status: 'proposed', date: '2025-01-02' },
      ];
      const result = formatDecisionTable(decisions);
      expect(result).toContain('ADR-001');
      expect(result).toContain('ADR-002');
      expect(result).toContain('First');
      expect(result).toContain('Second');
    });
  });
});
