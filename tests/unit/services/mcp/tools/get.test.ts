/**
 * T054: Unit tests for accrete_get_decision tool
 */

import { describe, it, expect, vi } from 'vitest';
import { AccreteGetDecisionInputSchema } from '../../../../../src/services/mcp/tools/get.js';

// Mock logger
vi.mock('../../../../../src/utils/logger.js', () => ({
  mcpLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('accrete_get_decision tool', () => {
  describe('AccreteGetDecisionInputSchema', () => {
    it('should accept valid ADR ID', () => {
      const result = AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR-001' });
      expect(result.decisionId).toBe('ADR-001');
    });

    it('should accept valid PDR ID', () => {
      const result = AccreteGetDecisionInputSchema.parse({ decisionId: 'PDR-042' });
      expect(result.decisionId).toBe('PDR-042');
    });

    it('should accept valid SDR ID', () => {
      const result = AccreteGetDecisionInputSchema.parse({ decisionId: 'SDR-999' });
      expect(result.decisionId).toBe('SDR-999');
    });

    it('should accept lowercase type', () => {
      const result = AccreteGetDecisionInputSchema.parse({ decisionId: 'adr-001' });
      expect(result.decisionId).toBe('adr-001');
    });

    it('should accept mixed case', () => {
      const result = AccreteGetDecisionInputSchema.parse({ decisionId: 'Adr-123' });
      expect(result.decisionId).toBe('Adr-123');
    });

    it('should reject invalid type prefix', () => {
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: 'XXX-001' })).toThrow();
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: 'OTHER-001' })).toThrow();
    });

    it('should reject missing hyphen', () => {
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR001' })).toThrow();
    });

    it('should reject wrong number of digits', () => {
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR-01' })).toThrow();
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR-0001' })).toThrow();
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR-1' })).toThrow();
    });

    it('should reject non-numeric characters after hyphen', () => {
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR-abc' })).toThrow();
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR-00a' })).toThrow();
    });

    it('should reject empty string', () => {
      expect(() => AccreteGetDecisionInputSchema.parse({ decisionId: '' })).toThrow();
    });

    it('should reject missing decisionId', () => {
      expect(() => AccreteGetDecisionInputSchema.parse({})).toThrow();
    });

    it('should accept boundary values', () => {
      expect(AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR-000' }).decisionId).toBe('ADR-000');
      expect(AccreteGetDecisionInputSchema.parse({ decisionId: 'ADR-999' }).decisionId).toBe('ADR-999');
    });
  });

  describe('decision ID normalization', () => {
    it('should match the expected format pattern', () => {
      const pattern = /^(ADR|PDR|SDR)-\d{3}$/i;
      expect('ADR-001').toMatch(pattern);
      expect('PDR-123').toMatch(pattern);
      expect('SDR-456').toMatch(pattern);
      expect('adr-789').toMatch(pattern);
      expect('Pdr-000').toMatch(pattern);
    });

    it('should not match invalid formats', () => {
      const pattern = /^(ADR|PDR|SDR)-\d{3}$/i;
      expect('ADR-1').not.toMatch(pattern);
      expect('ADR-12').not.toMatch(pattern);
      expect('ADR-1234').not.toMatch(pattern);
      expect('XXX-001').not.toMatch(pattern);
      expect('ADR001').not.toMatch(pattern);
    });
  });
});
