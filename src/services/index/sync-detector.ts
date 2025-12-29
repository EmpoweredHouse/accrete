/**
 * T030-T031: SyncDetector for hash-based change detection
 *
 * Detects changes between filesystem and index state.
 */

import { readFile } from 'fs/promises';
import { join } from 'path';
import type { IndexState } from '../../models/index-state.js';
import { DocumentProcessor } from './document-processor.js';

/**
 * Change detection result
 */
export interface SyncChanges {
  /** New files not in index */
  added: string[];

  /** Files with content changes */
  updated: string[];

  /** Files in index but removed from filesystem */
  removed: string[];

  /** Files unchanged */
  unchanged: string[];
}

/**
 * T030: SyncDetector class
 */
export class SyncDetector {
  private readonly rootDir: string;
  private readonly documentProcessor: DocumentProcessor;

  constructor(rootDir: string = process.cwd()) {
    this.rootDir = rootDir;
    this.documentProcessor = new DocumentProcessor(rootDir);
  }

  /**
   * T031: Detect changes between filesystem and index state
   */
  async detectChanges(state: IndexState): Promise<SyncChanges> {
    const changes: SyncChanges = {
      added: [],
      updated: [],
      removed: [],
      unchanged: [],
    };

    // Discover current files on filesystem
    const currentPaths = await this.documentProcessor.discover();
    const currentPathSet = new Set(currentPaths);

    // Check for removed files (in index but not on filesystem)
    for (const path of Object.keys(state.documents)) {
      if (!currentPathSet.has(path)) {
        changes.removed.push(path);
      }
    }

    // Check each current file
    for (const path of currentPaths) {
      const existingDoc = state.documents[path];

      if (!existingDoc) {
        // New file
        changes.added.push(path);
      } else {
        // Check if content changed
        const hasChanged = await this.hasContentChanged(path, existingDoc.contentHash);

        if (hasChanged) {
          changes.updated.push(path);
        } else {
          changes.unchanged.push(path);
        }
      }
    }

    return changes;
  }

  /**
   * Check if file content has changed from stored hash
   */
  private async hasContentChanged(path: string, storedHash: string): Promise<boolean> {
    try {
      const absolutePath = path.startsWith('/') ? path : join(this.rootDir, path);
      const content = await readFile(absolutePath, 'utf-8');
      const currentHash = this.documentProcessor.hash(content);
      return currentHash !== storedHash;
    } catch {
      // File read error - treat as changed
      return true;
    }
  }

  /**
   * Get summary of changes
   */
  static summarize(changes: SyncChanges): string {
    const parts: string[] = [];

    if (changes.added.length > 0) {
      parts.push(`${changes.added.length} added`);
    }
    if (changes.updated.length > 0) {
      parts.push(`${changes.updated.length} updated`);
    }
    if (changes.removed.length > 0) {
      parts.push(`${changes.removed.length} removed`);
    }
    if (changes.unchanged.length > 0) {
      parts.push(`${changes.unchanged.length} unchanged`);
    }

    return parts.join(', ') || 'No changes';
  }
}
