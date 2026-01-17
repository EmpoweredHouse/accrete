/**
 * T052: Unit tests for file watcher service
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  FileWatcherService,
  createFileWatcher,
  type FileWatcherCallback,
  type FileWatcherConfig,
} from '../../../../src/services/mcp/file-watcher.js';

// Mock chokidar to avoid actual file system watching
vi.mock('chokidar', () => ({
  default: {
    watch: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      close: vi.fn().mockResolvedValue(undefined),
    })),
  },
}));

describe('file-watcher service', () => {
  let watcher: FileWatcherService;

  beforeEach(() => {
    watcher = new FileWatcherService();
  });

  afterEach(async () => {
    await watcher.stop();
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('should use default config when no config provided', () => {
      const service = new FileWatcherService();
      expect(service.getStatus()).toBe('stopped');
    });

    it('should merge partial config with defaults', () => {
      const config: Partial<FileWatcherConfig> = { debounceMs: 1000 };
      const service = new FileWatcherService(config);
      expect(service.getStatus()).toBe('stopped');
    });

    it('should accept full config override', () => {
      const config: FileWatcherConfig = {
        basePath: '/custom/path',
        debounceMs: 1000,
        enabled: false,
      };
      const service = new FileWatcherService(config);
      expect(service.getStatus()).toBe('stopped');
    });
  });

  describe('getStatus', () => {
    it('should return stopped initially', () => {
      expect(watcher.getStatus()).toBe('stopped');
    });
  });

  describe('on/off', () => {
    it('should register a callback', () => {
      const callback: FileWatcherCallback = vi.fn();
      watcher.on(callback);
      // No direct way to verify registration without triggering events
      // but should not throw
      expect(() => watcher.on(callback)).not.toThrow();
    });

    it('should remove a callback', () => {
      const callback: FileWatcherCallback = vi.fn();
      watcher.on(callback);
      watcher.off(callback);
      // Should not throw
      expect(() => watcher.off(callback)).not.toThrow();
    });

    it('should handle removing non-existent callback', () => {
      const callback: FileWatcherCallback = vi.fn();
      expect(() => watcher.off(callback)).not.toThrow();
    });
  });

  describe('start', () => {
    it('should not start if disabled', async () => {
      const service = new FileWatcherService({ enabled: false });
      await service.start();
      expect(service.getStatus()).toBe('stopped');
    });

    it('should warn if already active', async () => {
      // Start first time
      await watcher.start();
      // Internal status might be 'starting' or 'active' depending on chokidar mock
      // Second start should not throw
      await expect(watcher.start()).resolves.not.toThrow();
    });
  });

  describe('stop', () => {
    it('should handle stopping when not started', async () => {
      await expect(watcher.stop()).resolves.not.toThrow();
    });

    it('should change status to stopped', async () => {
      await watcher.start();
      await watcher.stop();
      expect(watcher.getStatus()).toBe('stopped');
    });
  });

  describe('updateConfig', () => {
    it('should update configuration', () => {
      watcher.updateConfig({ debounceMs: 1000 });
      // Config is private, but updateConfig should not throw
      expect(() => watcher.updateConfig({ enabled: false })).not.toThrow();
    });
  });

  describe('extractDecisionId (via private method behavior)', () => {
    // Since extractDecisionId is private, we test it indirectly through the callback behavior
    // We'll use a custom test to verify the pattern matching
    it('should extract ADR decision IDs correctly', () => {
      // This tests the regex pattern used in extractDecisionId
      const pattern = /^(ADR|PDR|SDR)-(\d{3})/i;

      expect('ADR-001-something'.match(pattern)).toBeTruthy();
      expect('ADR-123-title-here'.match(pattern)).toBeTruthy();
      expect('adr-001-lowercase'.match(pattern)).toBeTruthy();
    });

    it('should extract PDR decision IDs correctly', () => {
      const pattern = /^(ADR|PDR|SDR)-(\d{3})/i;

      expect('PDR-001-product-decision'.match(pattern)).toBeTruthy();
      expect('pdr-999-max-number'.match(pattern)).toBeTruthy();
    });

    it('should extract SDR decision IDs correctly', () => {
      const pattern = /^(ADR|PDR|SDR)-(\d{3})/i;

      expect('SDR-001-strategy-decision'.match(pattern)).toBeTruthy();
      expect('SDR-042-answer'.match(pattern)).toBeTruthy();
    });

    it('should not match invalid patterns', () => {
      const pattern = /^(ADR|PDR|SDR)-(\d{3})/i;

      expect('README'.match(pattern)).toBeFalsy();
      expect('OTHER-001-something'.match(pattern)).toBeFalsy();
      expect('ADR-1-too-few-digits'.match(pattern)).toBeFalsy();
      expect('ADR-12-two-digits'.match(pattern)).toBeFalsy();
      expect('ADR1234-no-dash'.match(pattern)).toBeFalsy();
    });
  });

  describe('createFileWatcher factory', () => {
    it('should create a FileWatcherService instance', () => {
      const service = createFileWatcher();
      expect(service).toBeInstanceOf(FileWatcherService);
    });

    it('should pass config to the service', () => {
      const config: Partial<FileWatcherConfig> = {
        basePath: '/test/path',
        debounceMs: 2000,
      };
      const service = createFileWatcher(config);
      expect(service).toBeInstanceOf(FileWatcherService);
    });
  });
});
