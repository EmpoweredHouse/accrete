/**
 * DismissedStore - YAML storage for dismissed conflicts
 *
 * Feature: 006-decision-conflict-detection
 * Task: T006
 */

import yaml from 'js-yaml';
import * as fs from '../filesystem.js';
import type {
  DismissedConflict,
  ConflictsStorage,
  IDismissedStore,
} from '../../models/conflict.js';

const CONFLICTS_DIR = '.accrete';
const CONFLICTS_FILE = 'conflicts.yml';

/**
 * Get the path to the conflicts.yml file
 */
function getConflictsPath(basePath: string = process.cwd()): string {
  return fs.resolvePath(basePath, CONFLICTS_DIR, CONFLICTS_FILE);
}

/**
 * DismissedStore implementation for persisting dismissed conflicts
 */
export class DismissedStore implements IDismissedStore {
  private readonly basePath: string;
  private cache: DismissedConflict[] | null = null;

  constructor(basePath: string = process.cwd()) {
    this.basePath = basePath;
  }

  /**
   * Load all dismissed conflicts from storage
   */
  async load(): Promise<DismissedConflict[]> {
    if (this.cache !== null) {
      return this.cache;
    }

    const conflictsPath = getConflictsPath(this.basePath);

    if (!(await fs.exists(conflictsPath))) {
      this.cache = [];
      return [];
    }

    try {
      const content = await fs.readFile(conflictsPath);
      const data = yaml.load(content) as ConflictsStorage | null;

      if (!data || !Array.isArray(data.dismissed)) {
        this.cache = [];
        return [];
      }

      // Parse dates from strings
      const dismissed = data.dismissed.map(d => ({
        ...d,
        dismissedAt: new Date(d.dismissedAt as unknown as string),
        expiresAt: d.expiresAt ? new Date(d.expiresAt as unknown as string) : undefined,
      }));

      this.cache = dismissed;
      return dismissed;
    } catch {
      this.cache = [];
      return [];
    }
  }

  /**
   * Save all dismissed conflicts to storage
   */
  private async saveAll(dismissed: DismissedConflict[]): Promise<void> {
    const conflictsPath = getConflictsPath(this.basePath);

    // Convert dates to ISO strings for YAML serialization
    const serializable: ConflictsStorage = {
      dismissed: dismissed.map(d => ({
        ...d,
        dismissedAt: d.dismissedAt.toISOString() as unknown as Date,
        expiresAt: d.expiresAt ? d.expiresAt.toISOString() as unknown as Date : undefined,
      })),
    };

    const content = yaml.dump(serializable, {
      indent: 2,
      lineWidth: 100,
      noRefs: true,
    });

    await fs.writeFile(conflictsPath, content);
    this.cache = dismissed;
  }

  /**
   * Save a dismissed conflict
   */
  async save(dismissed: DismissedConflict): Promise<void> {
    const all = await this.load();

    // Check if already exists
    const existingIndex = all.findIndex(d => d.id === dismissed.id);
    if (existingIndex >= 0) {
      // Update existing
      all[existingIndex] = dismissed;
    } else {
      // Add new
      all.push(dismissed);
    }

    await this.saveAll(all);
  }

  /**
   * Remove a dismissed conflict (restore it)
   */
  async remove(conflictId: string): Promise<boolean> {
    const all = await this.load();
    const initialLength = all.length;

    const filtered = all.filter(d => d.id !== conflictId);

    if (filtered.length === initialLength) {
      return false; // Not found
    }

    await this.saveAll(filtered);
    return true;
  }

  /**
   * Check if a conflict is dismissed (and not expired)
   */
  async isDismissed(conflictId: string): Promise<boolean> {
    const dismissed = await this.get(conflictId);

    if (!dismissed) {
      return false;
    }

    // Check expiry
    if (dismissed.expiresAt && new Date() > dismissed.expiresAt) {
      return false;
    }

    return true;
  }

  /**
   * Get a specific dismissed conflict by ID
   */
  async get(conflictId: string): Promise<DismissedConflict | null> {
    const all = await this.load();
    return all.find(d => d.id === conflictId) ?? null;
  }

  /**
   * Clear the cache (useful for testing)
   */
  clearCache(): void {
    this.cache = null;
  }

  /**
   * Get all expired dismissals
   */
  async getExpired(): Promise<DismissedConflict[]> {
    const all = await this.load();
    const now = new Date();

    return all.filter(d => d.expiresAt && now > d.expiresAt);
  }

  /**
   * Get all non-expired dismissals
   */
  async getActive(): Promise<DismissedConflict[]> {
    const all = await this.load();
    const now = new Date();

    return all.filter(d => !d.expiresAt || now <= d.expiresAt);
  }
}
