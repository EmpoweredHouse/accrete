/**
 * Tests for document-processor service
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DocumentProcessor } from '../../../../src/services/index/document-processor.js';
import { createHash } from 'crypto';

// Mock fs/promises
vi.mock('fs/promises', () => ({
  readFile: vi.fn(),
  readdir: vi.fn(),
  stat: vi.fn(),
}));

import { readFile, readdir, stat } from 'fs/promises';

const mockReadFile = vi.mocked(readFile);
const mockReaddir = vi.mocked(readdir);
const mockStat = vi.mocked(stat);

describe('DocumentProcessor', () => {
  let processor: DocumentProcessor;

  beforeEach(() => {
    processor = new DocumentProcessor('/test/root');
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('hash', () => {
    it('should calculate SHA-256 hash of content', () => {
      const content = 'test content';
      const expectedHash = createHash('sha256').update(content).digest('hex');

      const hash = processor.hash(content);

      expect(hash).toBe(expectedHash);
    });

    it('should return consistent hash for same content', () => {
      const content = 'consistent content';

      const hash1 = processor.hash(content);
      const hash2 = processor.hash(content);

      expect(hash1).toBe(hash2);
    });

    it('should return different hashes for different content', () => {
      const hash1 = processor.hash('content 1');
      const hash2 = processor.hash('content 2');

      expect(hash1).not.toBe(hash2);
    });

    it('should handle empty string', () => {
      const hash = processor.hash('');
      expect(hash).toBeDefined();
      expect(hash).toHaveLength(64); // SHA-256 produces 64 hex characters
    });

    it('should handle unicode content', () => {
      const hash = processor.hash('Unicode: 日本語 🚀');
      expect(hash).toBeDefined();
      expect(hash).toHaveLength(64);
    });
  });

  describe('excerpt', () => {
    it('should return content unchanged if shorter than maxLength', () => {
      const content = 'Short content';
      const excerpt = processor.excerpt(content, 200);
      expect(excerpt).toBe('Short content');
    });

    it('should truncate long content', () => {
      const content = 'This is a very long piece of content that exceeds the maximum length and should be truncated';
      const excerpt = processor.excerpt(content, 50);
      expect(excerpt.length).toBeLessThanOrEqual(53);
      expect(excerpt).toMatch(/\.\.\.$/);
    });

    it('should remove markdown headers', () => {
      const content = '# Header\n## Subheader\nActual content here';
      const excerpt = processor.excerpt(content);
      expect(excerpt).not.toContain('#');
      expect(excerpt).toContain('Actual content here');
    });

    it('should replace markdown links with text', () => {
      const content = 'Check out [this link](https://example.com) for more';
      const excerpt = processor.excerpt(content);
      expect(excerpt).toBe('Check out this link for more');
    });

    it('should remove emphasis markers', () => {
      const content = 'This is **bold** and *italic* and `code`';
      const excerpt = processor.excerpt(content);
      expect(excerpt).toBe('This is bold and italic and code');
    });

    it('should replace newlines with spaces', () => {
      const content = 'Line one\n\nLine two\nLine three';
      const excerpt = processor.excerpt(content);
      expect(excerpt).toBe('Line one Line two Line three');
    });

    it('should use default maxLength of 200', () => {
      const longContent = 'word '.repeat(100);
      const excerpt = processor.excerpt(longContent);
      expect(excerpt.length).toBeLessThanOrEqual(203);
    });
  });

  describe('parse', () => {
    const validDecisionContent = `---
type: adr
number: 1
title: Test Decision
status: accepted
date: 2025-01-15
authors:
  - John Doe
tags:
  - testing
---

## Context

This is the context.

## Decision

We decided to test.

## Consequences

Testing works.
`;

    it('should parse a valid decision record', async () => {
      mockReadFile.mockResolvedValue(validDecisionContent);

      const result = await processor.parse('.decisions/adr/001-test.md');

      expect(result.id).toBe('ADR-001');
      expect(result.type).toBe('adr');
      expect(result.title).toBe('Test Decision');
      expect(result.status).toBe('accepted');
      // js-yaml may convert date strings to Date objects
      // The Date can be formatted as ISO string or locale string
      expect(String(result.date)).toMatch(/Jan.*15.*2025|2025-01-15/);
      expect(result.authors).toEqual(['John Doe']);
      expect(result.tags).toEqual(['testing']);
    });

    it('should extract content without frontmatter', async () => {
      mockReadFile.mockResolvedValue(validDecisionContent);

      const result = await processor.parse('.decisions/adr/001-test.md');

      expect(result.content).toContain('## Context');
      expect(result.content).not.toContain('---');
      expect(result.content).not.toContain('type: adr');
    });

    it('should throw error for missing frontmatter', async () => {
      mockReadFile.mockResolvedValue('# Just content\nNo frontmatter here');

      await expect(processor.parse('.decisions/adr/001-test.md')).rejects.toThrow(
        /missing YAML frontmatter/
      );
    });

    it('should throw error for missing required fields', async () => {
      const incompleteContent = `---
type: adr
---

Just some content
`;
      mockReadFile.mockResolvedValue(incompleteContent);

      await expect(processor.parse('.decisions/adr/001-test.md')).rejects.toThrow(
        /missing required frontmatter fields/
      );
    });

    it('should handle absolute paths', async () => {
      mockReadFile.mockResolvedValue(validDecisionContent);

      const result = await processor.parse('/absolute/path/to/decision.md');

      expect(mockReadFile).toHaveBeenCalledWith('/absolute/path/to/decision.md', 'utf-8');
      expect(result.id).toBe('ADR-001');
    });

    it('should handle relative paths', async () => {
      mockReadFile.mockResolvedValue(validDecisionContent);

      const result = await processor.parse('.decisions/adr/001-test.md');

      expect(mockReadFile).toHaveBeenCalledWith('/test/root/.decisions/adr/001-test.md', 'utf-8');
      expect(result.path).toBe('.decisions/adr/001-test.md');
    });

    it('should pad number to 3 digits in ID', async () => {
      const contentWithSmallNumber = validDecisionContent.replace('number: 1', 'number: 5');
      mockReadFile.mockResolvedValue(contentWithSmallNumber);

      const result = await processor.parse('.decisions/adr/005-test.md');

      expect(result.id).toBe('ADR-005');
    });

    it('should handle missing optional fields', async () => {
      const minimalContent = `---
type: pdr
title: Minimal Decision
status: proposed
---

Content only
`;
      mockReadFile.mockResolvedValue(minimalContent);

      const result = await processor.parse('.decisions/pdr/001-minimal.md');

      expect(result.id).toBe('PDR-000'); // No number defaults to 000
      expect(result.authors).toEqual([]);
      expect(result.tags).toEqual([]);
    });

    it('should handle superseded_by field', async () => {
      const supersededContent = `---
type: adr
number: 1
title: Old Decision
status: superseded
superseded_by: ADR-002
---

Old content
`;
      mockReadFile.mockResolvedValue(supersededContent);

      const result = await processor.parse('.decisions/adr/001-old.md');

      expect(result.supersededBy).toBe('ADR-002');
    });
  });

  describe('discover', () => {
    it('should return empty array if .decisions directory does not exist', async () => {
      mockStat.mockRejectedValue(new Error('ENOENT'));

      const paths = await processor.discover();

      expect(paths).toEqual([]);
    });

    it('should find markdown files in .decisions directory', async () => {
      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'adr', isDirectory: () => true, isFile: () => false },
        { name: 'pdr', isDirectory: () => true, isFile: () => false },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-decision.md', isDirectory: () => false, isFile: () => true },
        { name: '002-another.md', isDirectory: () => false, isFile: () => true },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-product.md', isDirectory: () => false, isFile: () => true },
      ] as any);

      const paths = await processor.discover();

      expect(paths).toHaveLength(3);
      expect(paths).toContain('.decisions/adr/001-decision.md');
      expect(paths).toContain('.decisions/adr/002-another.md');
      expect(paths).toContain('.decisions/pdr/001-product.md');
    });

    it('should ignore non-markdown files', async () => {
      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'adr', isDirectory: () => true, isFile: () => false },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-decision.md', isDirectory: () => false, isFile: () => true },
        { name: '.gitkeep', isDirectory: () => false, isFile: () => true },
        { name: 'notes.txt', isDirectory: () => false, isFile: () => true },
      ] as any);

      const paths = await processor.discover();

      expect(paths).toHaveLength(1);
      expect(paths[0]).toContain('.md');
    });

    it('should recursively search subdirectories', async () => {
      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'adr', isDirectory: () => true, isFile: () => false },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'v1', isDirectory: () => true, isFile: () => false },
        { name: '001-top.md', isDirectory: () => false, isFile: () => true },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-nested.md', isDirectory: () => false, isFile: () => true },
      ] as any);

      const paths = await processor.discover();

      expect(paths).toHaveLength(2);
    });
  });
});
