/**
 * Tests for search-result model
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_SEARCH_OPTIONS, type SearchOptions } from '../../../src/models/search-result.js';

describe('search-result model', () => {
  describe('DEFAULT_SEARCH_OPTIONS', () => {
    it('should have the correct default threshold', () => {
      // 0.3 is appropriate for L2 distance with normalized embeddings
      expect(DEFAULT_SEARCH_OPTIONS.threshold).toBe(0.3);
    });

    it('should have the correct default limit', () => {
      expect(DEFAULT_SEARCH_OPTIONS.limit).toBe(10);
    });

    it('should have empty types array by default', () => {
      expect(DEFAULT_SEARCH_OPTIONS.types).toEqual([]);
    });

    it('should have empty statuses array by default', () => {
      expect(DEFAULT_SEARCH_OPTIONS.statuses).toEqual([]);
    });

    it('should not include content by default', () => {
      expect(DEFAULT_SEARCH_OPTIONS.includeContent).toBe(false);
    });

    it('should have all required SearchOptions properties', () => {
      // Verify all properties are defined (Required<SearchOptions>)
      expect(DEFAULT_SEARCH_OPTIONS.threshold).toBeDefined();
      expect(DEFAULT_SEARCH_OPTIONS.limit).toBeDefined();
      expect(DEFAULT_SEARCH_OPTIONS.types).toBeDefined();
      expect(DEFAULT_SEARCH_OPTIONS.statuses).toBeDefined();
      expect(DEFAULT_SEARCH_OPTIONS.includeContent).toBeDefined();
    });

    it('should have threshold within valid range', () => {
      expect(DEFAULT_SEARCH_OPTIONS.threshold).toBeGreaterThanOrEqual(0);
      expect(DEFAULT_SEARCH_OPTIONS.threshold).toBeLessThanOrEqual(1);
    });

    it('should have positive limit', () => {
      expect(DEFAULT_SEARCH_OPTIONS.limit).toBeGreaterThan(0);
    });

    it('should be usable as SearchOptions', () => {
      const options: SearchOptions = { ...DEFAULT_SEARCH_OPTIONS };
      expect(options).toBeDefined();
    });
  });
});
