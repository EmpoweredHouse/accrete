/**
 * Tests for decision-vector model
 */

import { describe, it, expect } from 'vitest';
import { DECISIONS_TABLE_NAME, VECTOR_DIMENSIONS } from '../../../src/models/decision-vector.js';

describe('decision-vector model', () => {
  describe('constants', () => {
    it('should export the correct table name', () => {
      expect(DECISIONS_TABLE_NAME).toBe('decisions');
    });

    it('should export the correct vector dimensions for MiniLM-L6-v2', () => {
      // Xenova/all-MiniLM-L6-v2 produces 384-dimensional embeddings
      expect(VECTOR_DIMENSIONS).toBe(384);
    });

    it('should have positive vector dimensions', () => {
      expect(VECTOR_DIMENSIONS).toBeGreaterThan(0);
    });
  });
});
