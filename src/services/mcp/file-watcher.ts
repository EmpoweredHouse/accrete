/**
 * T008: File Watcher Service
 *
 * Cross-platform file watching for decision records using chokidar.
 * Emits events when decision files are added, changed, or removed.
 * Supports debouncing to prevent rapid successive updates.
 */

import chokidar, { FSWatcher } from 'chokidar';
import * as path from 'path';
import { DECISIONS_DIR } from '../../models/config.js';
import { mcpLogger } from '../../utils/logger.js';

/**
 * File watcher event types
 */
export type FileWatcherEvent = 'add' | 'change' | 'unlink';

/**
 * File watcher event callback
 */
export type FileWatcherCallback = (
  event: FileWatcherEvent,
  filePath: string,
  decisionId?: string
) => void;

/**
 * File watcher configuration
 */
export interface FileWatcherConfig {
  basePath: string;
  debounceMs: number;
  enabled: boolean;
}

/**
 * Default file watcher configuration
 */
const DEFAULT_CONFIG: FileWatcherConfig = {
  basePath: process.cwd(),
  debounceMs: 500,
  enabled: true,
};

/**
 * File watcher status
 */
export type FileWatcherStatus = 'stopped' | 'starting' | 'active' | 'error';

/**
 * Decision file watcher service
 *
 * Watches the .decisions/ directory for changes to decision files.
 * Supports debouncing and emits events for add/change/remove operations.
 */
export class FileWatcherService {
  private watcher: FSWatcher | null = null;
  private config: FileWatcherConfig;
  private status: FileWatcherStatus = 'stopped';
  private callbacks: Set<FileWatcherCallback> = new Set();
  private debounceTimers: Map<string, NodeJS.Timeout> = new Map();

  constructor(config: Partial<FileWatcherConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Get current watcher status
   */
  getStatus(): FileWatcherStatus {
    return this.status;
  }

  /**
   * Register an event callback
   */
  on(callback: FileWatcherCallback): void {
    this.callbacks.add(callback);
  }

  /**
   * Remove an event callback
   */
  off(callback: FileWatcherCallback): void {
    this.callbacks.delete(callback);
  }

  /**
   * Emit event to all registered callbacks
   */
  private emit(event: FileWatcherEvent, filePath: string): void {
    const decisionId = this.extractDecisionId(filePath);

    for (const callback of this.callbacks) {
      try {
        callback(event, filePath, decisionId);
      } catch (error) {
        mcpLogger.error('File watcher callback error', {
          error: error instanceof Error ? error.message : String(error),
          filePath,
        });
      }
    }
  }

  /**
   * Extract decision ID from file path
   * e.g., .decisions/adr/ADR-001-something.md -> ADR-001
   */
  private extractDecisionId(filePath: string): string | undefined {
    const basename = path.basename(filePath, '.md');
    const match = basename.match(/^(ADR|PDR|SDR)-(\d{3})/i);

    if (match) {
      return `${match[1].toUpperCase()}-${match[2]}`;
    }

    return undefined;
  }

  /**
   * Handle file event with debouncing
   */
  private handleEvent(event: FileWatcherEvent, filePath: string): void {
    // Clear existing debounce timer for this file
    const existingTimer = this.debounceTimers.get(filePath);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    // Set new debounce timer
    const timer = setTimeout(() => {
      this.debounceTimers.delete(filePath);
      mcpLogger.debug(`File ${event}: ${filePath}`);
      this.emit(event, filePath);
    }, this.config.debounceMs);

    this.debounceTimers.set(filePath, timer);
  }

  /**
   * Start watching for file changes
   */
  async start(): Promise<void> {
    if (!this.config.enabled) {
      mcpLogger.info('File watching is disabled');
      return;
    }

    if (this.status === 'active') {
      mcpLogger.warn('File watcher is already active');
      return;
    }

    this.status = 'starting';
    const watchPath = path.join(this.config.basePath, DECISIONS_DIR, '**', '*.md');

    mcpLogger.info('Starting file watcher', { path: watchPath });

    try {
      this.watcher = chokidar.watch(watchPath, {
        persistent: true,
        ignoreInitial: true,
        awaitWriteFinish: {
          stabilityThreshold: 100,
          pollInterval: 50,
        },
        ignored: [
          /(^|[\/\\])\../,  // Ignore dotfiles
          /node_modules/,   // Ignore node_modules
        ],
      });

      // Register event handlers
      this.watcher
        .on('add', (filePath) => this.handleEvent('add', filePath))
        .on('change', (filePath) => this.handleEvent('change', filePath))
        .on('unlink', (filePath) => this.handleEvent('unlink', filePath))
        .on('error', (error) => {
          this.status = 'error';
          mcpLogger.error('File watcher error', {
            error: error instanceof Error ? error.message : String(error),
          });
        })
        .on('ready', () => {
          this.status = 'active';
          mcpLogger.info('File watcher ready');
        });
    } catch (error) {
      this.status = 'error';
      mcpLogger.error('Failed to start file watcher', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Stop watching for file changes
   */
  async stop(): Promise<void> {
    if (!this.watcher) {
      return;
    }

    mcpLogger.info('Stopping file watcher');

    // Clear all debounce timers
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();

    // Close watcher
    await this.watcher.close();
    this.watcher = null;
    this.status = 'stopped';

    mcpLogger.info('File watcher stopped');
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<FileWatcherConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * Create a file watcher service instance
 */
export function createFileWatcher(config?: Partial<FileWatcherConfig>): FileWatcherService {
  return new FileWatcherService(config);
}
