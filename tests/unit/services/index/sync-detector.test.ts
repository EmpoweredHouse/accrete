/**
 * Tests for sync-detector service
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SyncDetector, type SyncChanges } from '../../../../src/services/index/sync-detector.js';
import type { IndexState } from '../../../../src/models/index-state.js';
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

describe('SyncDetector', () => {
  let detector: SyncDetector;

  beforeEach(() => {
    detector = new SyncDetector('/test/root');
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // Helper to calculate hash
  const hash = (content: string): string => {
    return createHash('sha256').update(content).digest('hex');
  };

  describe('SyncDetector.summarize (static)', () => {
    it('should summarize changes with all categories', () => {
      const changes: SyncChanges = {
        added: ['file1.md', 'file2.md'],
        updated: ['file3.md'],
        removed: ['file4.md', 'file5.md', 'file6.md'],
        unchanged: ['file7.md'],
      };

      const summary = SyncDetector.summarize(changes);

      expect(summary).toContain('2 added');
      expect(summary).toContain('1 updated');
      expect(summary).toContain('3 removed');
      expect(summary).toContain('1 unchanged');
    });

    it('should only include non-empty categories', () => {
      const changes: SyncChanges = {
        added: ['file1.md'],
        updated: [],
        removed: [],
        unchanged: ['file2.md', 'file3.md'],
      };

      const summary = SyncDetector.summarize(changes);

      expect(summary).toBe('1 added, 2 unchanged');
      expect(summary).not.toContain('updated');
      expect(summary).not.toContain('removed');
    });

    it('should return "No changes" for empty changes', () => {
      const changes: SyncChanges = {
        added: [],
        updated: [],
        removed: [],
        unchanged: [],
      };

      const summary = SyncDetector.summarize(changes);

      expect(summary).toBe('No changes');
    });

    it('should handle single added file', () => {
      const changes: SyncChanges = {
        added: ['newfile.md'],
        updated: [],
        removed: [],
        unchanged: [],
      };

      const summary = SyncDetector.summarize(changes);

      expect(summary).toBe('1 added');
    });

    it('should handle only unchanged files', () => {
      const changes: SyncChanges = {
        added: [],
        updated: [],
        removed: [],
        unchanged: ['file1.md', 'file2.md'],
      };

      const summary = SyncDetector.summarize(changes);

      expect(summary).toBe('2 unchanged');
    });

    it('should handle only removed files', () => {
      const changes: SyncChanges = {
        added: [],
        updated: [],
        removed: ['deleted.md'],
        unchanged: [],
      };

      const summary = SyncDetector.summarize(changes);

      expect(summary).toBe('1 removed');
    });
  });

  describe('detectChanges', () => {
    const createIndexState = (documents: Record<string, { contentHash: string }>): IndexState => ({
      version: '1.0.0',
      embeddingModel: 'test-model',
      lastRebuild: new Date().toISOString(),
      lastSync: new Date().toISOString(),
      documentCount: Object.keys(documents).length,
      documents: Object.fromEntries(
        Object.entries(documents).map(([path, { contentHash }]) => [
          path,
          { id: path, contentHash, indexedAt: new Date().toISOString() },
        ])
      ),
    });

    it('should detect new files (added)', async () => {
      // Setup: filesystem has files, index is empty
      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'adr', isDirectory: () => true, isFile: () => false },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-new.md', isDirectory: () => false, isFile: () => true },
      ] as any);

      const state = createIndexState({});

      const changes = await detector.detectChanges(state);

      expect(changes.added).toHaveLength(1);
      expect(changes.added[0]).toContain('001-new.md');
      expect(changes.updated).toHaveLength(0);
      expect(changes.removed).toHaveLength(0);
    });

    it('should detect removed files', async () => {
      // Setup: index has files, filesystem is empty
      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([] as any);

      const state = createIndexState({
        '.decisions/adr/001-deleted.md': { contentHash: hash('old content') },
      });

      const changes = await detector.detectChanges(state);

      expect(changes.removed).toHaveLength(1);
      expect(changes.removed[0]).toBe('.decisions/adr/001-deleted.md');
      expect(changes.added).toHaveLength(0);
    });

    it('should detect unchanged files', async () => {
      const content = 'unchanged content';
      const contentHash = hash(content);

      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'adr', isDirectory: () => true, isFile: () => false },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-unchanged.md', isDirectory: () => false, isFile: () => true },
      ] as any);
      mockReadFile.mockResolvedValue(content);

      const state = createIndexState({
        '.decisions/adr/001-unchanged.md': { contentHash },
      });

      const changes = await detector.detectChanges(state);

      expect(changes.unchanged).toHaveLength(1);
      expect(changes.unchanged[0]).toContain('001-unchanged.md');
      expect(changes.updated).toHaveLength(0);
    });

    it('should detect updated files (content changed)', async () => {
      const oldContent = 'old content';
      const newContent = 'new content';

      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'adr', isDirectory: () => true, isFile: () => false },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-modified.md', isDirectory: () => false, isFile: () => true },
      ] as any);
      mockReadFile.mockResolvedValue(newContent);

      const state = createIndexState({
        '.decisions/adr/001-modified.md': { contentHash: hash(oldContent) },
      });

      const changes = await detector.detectChanges(state);

      expect(changes.updated).toHaveLength(1);
      expect(changes.updated[0]).toContain('001-modified.md');
    });

    it('should handle mixed changes', async () => {
      const unchangedContent = 'unchanged';
      const updatedOldContent = 'old';
      const updatedNewContent = 'new';

      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'adr', isDirectory: () => true, isFile: () => false },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-unchanged.md', isDirectory: () => false, isFile: () => true },
        { name: '002-updated.md', isDirectory: () => false, isFile: () => true },
        { name: '003-new.md', isDirectory: () => false, isFile: () => true },
      ] as any);

      // Mock readFile to return different content based on path
      mockReadFile.mockImplementation(async (path: any) => {
        if (path.includes('001-unchanged')) return unchangedContent;
        if (path.includes('002-updated')) return updatedNewContent;
        throw new Error('Unexpected read');
      });

      const state = createIndexState({
        '.decisions/adr/001-unchanged.md': { contentHash: hash(unchangedContent) },
        '.decisions/adr/002-updated.md': { contentHash: hash(updatedOldContent) },
        '.decisions/adr/004-deleted.md': { contentHash: hash('deleted') },
      });

      const changes = await detector.detectChanges(state);

      expect(changes.unchanged).toHaveLength(1);
      expect(changes.updated).toHaveLength(1);
      expect(changes.added).toHaveLength(1);
      expect(changes.removed).toHaveLength(1);
    });

    it('should treat file read errors as changes', async () => {
      mockStat.mockResolvedValue({} as any);
      mockReaddir.mockResolvedValueOnce([
        { name: 'adr', isDirectory: () => true, isFile: () => false },
      ] as any);
      mockReaddir.mockResolvedValueOnce([
        { name: '001-error.md', isDirectory: () => false, isFile: () => true },
      ] as any);
      mockReadFile.mockRejectedValue(new Error('Permission denied'));

      const state = createIndexState({
        '.decisions/adr/001-error.md': { contentHash: hash('some content') },
      });

      const changes = await detector.detectChanges(state);

      // File read error should be treated as changed (updated)
      expect(changes.updated).toHaveLength(1);
    });

    it('should handle empty decisions directory', async () => {
      mockStat.mockRejectedValue(new Error('ENOENT'));

      const state = createIndexState({
        '.decisions/adr/001-orphan.md': { contentHash: hash('content') },
      });

      const changes = await detector.detectChanges(state);

      // All indexed files should be marked as removed
      expect(changes.removed).toHaveLength(1);
      expect(changes.added).toHaveLength(0);
      expect(changes.unchanged).toHaveLength(0);
    });
  });
});
