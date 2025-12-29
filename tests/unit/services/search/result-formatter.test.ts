/**
 * Tests for result-formatter service
 */

import { describe, it, expect } from 'vitest';
import {
  formatResults,
  createExcerpt,
  filterByThreshold,
  sortByScore,
  type LanceDBResult,
} from '../../../../src/services/search/result-formatter.js';
import type { SearchResult } from '../../../../src/models/search-result.js';

describe('result-formatter service', () => {
  describe('formatResults', () => {
    it('should convert LanceDB results to SearchResult format', () => {
      const lanceResults: LanceDBResult[] = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'Test Decision',
          status: 'accepted',
          content: 'Test content for the decision.',
          _distance: 0.2,
        },
      ];

      const results = formatResults(lanceResults);

      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('ADR-001');
      expect(results[0].path).toBe('.decisions/adr/001-test.md');
      expect(results[0].type).toBe('adr');
      expect(results[0].title).toBe('Test Decision');
      expect(results[0].status).toBe('accepted');
    });

    it('should convert distance to similarity score', () => {
      const lanceResults: LanceDBResult[] = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'Test',
          status: 'accepted',
          content: 'Content',
          _distance: 0.4,
        },
      ];

      const results = formatResults(lanceResults);

      // Score should be 1 - (distance / 2) = 1 - 0.2 = 0.8
      expect(results[0].score).toBe(0.8);
    });

    it('should default to score of 1 when distance is undefined', () => {
      const lanceResults: LanceDBResult[] = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'Test',
          status: 'accepted',
          content: 'Content',
        },
      ];

      const results = formatResults(lanceResults);

      expect(results[0].score).toBe(1);
    });

    it('should create excerpts from content', () => {
      const lanceResults: LanceDBResult[] = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'Test',
          status: 'accepted',
          content: 'Short content',
          _distance: 0,
        },
      ];

      const results = formatResults(lanceResults);

      expect(results[0].excerpt).toBe('Short content');
    });

    it('should handle multiple results', () => {
      const lanceResults: LanceDBResult[] = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'First',
          status: 'accepted',
          content: 'First content',
          _distance: 0.2,
        },
        {
          id: 'PDR-002',
          path: '.decisions/pdr/002-test.md',
          type: 'pdr',
          title: 'Second',
          status: 'proposed',
          content: 'Second content',
          _distance: 0.4,
        },
      ];

      const results = formatResults(lanceResults);

      expect(results).toHaveLength(2);
      expect(results[0].id).toBe('ADR-001');
      // Score = 1 - (0.2 / 2) = 0.9
      expect(results[0].score).toBe(0.9);
      expect(results[1].id).toBe('PDR-002');
      // Score = 1 - (0.4 / 2) = 0.8
      expect(results[1].score).toBe(0.8);
    });

    it('should return empty array for empty input', () => {
      const results = formatResults([]);
      expect(results).toEqual([]);
    });

    it('should use custom excerpt length', () => {
      const longContent = 'This is a very long content that should be truncated when using a short excerpt length parameter';
      const lanceResults: LanceDBResult[] = [
        {
          id: 'ADR-001',
          path: '.decisions/adr/001-test.md',
          type: 'adr',
          title: 'Test',
          status: 'accepted',
          content: longContent,
          _distance: 0,
        },
      ];

      const results = formatResults(lanceResults, 50);

      expect(results[0].excerpt.length).toBeLessThanOrEqual(53); // 50 + "..."
    });
  });

  describe('createExcerpt', () => {
    it('should return content unchanged if shorter than maxLength', () => {
      const content = 'Short content';
      const excerpt = createExcerpt(content, 200);
      expect(excerpt).toBe('Short content');
    });

    it('should truncate long content', () => {
      const content = 'This is a very long piece of content that exceeds the maximum length and should be truncated at a word boundary';
      const excerpt = createExcerpt(content, 50);
      expect(excerpt.length).toBeLessThanOrEqual(53); // 50 + "..."
      expect(excerpt).toMatch(/\.\.\.$/);
    });

    it('should remove markdown headers', () => {
      const content = '# Header\n## Subheader\nActual content here';
      const excerpt = createExcerpt(content);
      expect(excerpt).not.toContain('#');
      expect(excerpt).toContain('Actual content here');
    });

    it('should replace markdown links with text', () => {
      const content = 'Check out [this link](https://example.com) for more';
      const excerpt = createExcerpt(content);
      expect(excerpt).toBe('Check out this link for more');
    });

    it('should remove emphasis markers', () => {
      const content = 'This is **bold** and *italic* and `code`';
      const excerpt = createExcerpt(content);
      expect(excerpt).toBe('This is bold and italic and code');
    });

    it('should replace newlines with spaces', () => {
      const content = 'Line one\n\nLine two\nLine three';
      const excerpt = createExcerpt(content);
      expect(excerpt).toBe('Line one Line two Line three');
    });

    it('should truncate at word boundary', () => {
      const content = 'Word1 Word2 Word3 Word4 Word5';
      const excerpt = createExcerpt(content, 15);
      // Should truncate at a space, not in the middle of a word
      expect(excerpt).toMatch(/^Word1 Word2\.\.\.$/);
    });

    it('should handle content with only markdown', () => {
      const content = '# Header\n## Another\n### Third';
      const excerpt = createExcerpt(content);
      expect(excerpt).toBe('');
    });

    it('should use default maxLength of 200', () => {
      const longContent = 'a '.repeat(200);
      const excerpt = createExcerpt(longContent);
      expect(excerpt.length).toBeLessThanOrEqual(203);
    });
  });

  describe('filterByThreshold', () => {
    const mockResults: SearchResult[] = [
      { id: 'ADR-001', path: '', type: 'adr', title: '', status: '', score: 0.9, excerpt: '' },
      { id: 'ADR-002', path: '', type: 'adr', title: '', status: '', score: 0.7, excerpt: '' },
      { id: 'ADR-003', path: '', type: 'adr', title: '', status: '', score: 0.5, excerpt: '' },
      { id: 'ADR-004', path: '', type: 'adr', title: '', status: '', score: 0.3, excerpt: '' },
    ];

    it('should filter results below threshold', () => {
      const filtered = filterByThreshold(mockResults, 0.6);
      expect(filtered).toHaveLength(2);
      expect(filtered.map((r) => r.id)).toEqual(['ADR-001', 'ADR-002']);
    });

    it('should include results at exactly threshold', () => {
      const filtered = filterByThreshold(mockResults, 0.7);
      expect(filtered).toHaveLength(2);
      expect(filtered.map((r) => r.id)).toContain('ADR-002');
    });

    it('should return all results when threshold is 0', () => {
      const filtered = filterByThreshold(mockResults, 0);
      expect(filtered).toHaveLength(4);
    });

    it('should return no results when threshold is 1', () => {
      const filtered = filterByThreshold(mockResults, 1);
      expect(filtered).toHaveLength(0);
    });

    it('should return empty array for empty input', () => {
      const filtered = filterByThreshold([], 0.5);
      expect(filtered).toEqual([]);
    });
  });

  describe('sortByScore', () => {
    const unsortedResults: SearchResult[] = [
      { id: 'ADR-001', path: '', type: 'adr', title: '', status: '', score: 0.5, excerpt: '' },
      { id: 'ADR-002', path: '', type: 'adr', title: '', status: '', score: 0.9, excerpt: '' },
      { id: 'ADR-003', path: '', type: 'adr', title: '', status: '', score: 0.7, excerpt: '' },
    ];

    it('should sort results by score in descending order', () => {
      const sorted = sortByScore(unsortedResults);
      expect(sorted[0].id).toBe('ADR-002'); // 0.9
      expect(sorted[1].id).toBe('ADR-003'); // 0.7
      expect(sorted[2].id).toBe('ADR-001'); // 0.5
    });

    it('should not mutate the original array', () => {
      const original = [...unsortedResults];
      sortByScore(unsortedResults);
      expect(unsortedResults).toEqual(original);
    });

    it('should return empty array for empty input', () => {
      const sorted = sortByScore([]);
      expect(sorted).toEqual([]);
    });

    it('should handle single element array', () => {
      const single: SearchResult[] = [
        { id: 'ADR-001', path: '', type: 'adr', title: '', status: '', score: 0.5, excerpt: '' },
      ];
      const sorted = sortByScore(single);
      expect(sorted).toHaveLength(1);
      expect(sorted[0].id).toBe('ADR-001');
    });

    it('should handle equal scores', () => {
      const equalScores: SearchResult[] = [
        { id: 'ADR-001', path: '', type: 'adr', title: '', status: '', score: 0.8, excerpt: '' },
        { id: 'ADR-002', path: '', type: 'adr', title: '', status: '', score: 0.8, excerpt: '' },
      ];
      const sorted = sortByScore(equalScores);
      expect(sorted).toHaveLength(2);
      // Both should be present with equal scores
      expect(sorted.map((r) => r.score)).toEqual([0.8, 0.8]);
    });
  });
});
