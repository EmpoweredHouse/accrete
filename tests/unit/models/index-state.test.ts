/**
 * Tests for index-state model
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  createInitialIndexState,
  INDEX_STATE_VERSION,
  INDEX_STATE_FILE,
  type IndexState,
} from '../../../src/models/index-state.js';

describe('index-state model', () => {
  describe('constants', () => {
    it('should export the correct schema version', () => {
      expect(INDEX_STATE_VERSION).toBe('1.0.0');
    });

    it('should export the correct state file path', () => {
      expect(INDEX_STATE_FILE).toBe('.lancedb/_state.json');
    });
  });

  describe('createInitialIndexState', () => {
    const testModelName = 'Xenova/all-MiniLM-L6-v2';
    let mockDate: Date;

    beforeEach(() => {
      // Mock Date to ensure consistent timestamps in tests
      mockDate = new Date('2025-01-15T10:30:00.000Z');
      vi.useFakeTimers();
      vi.setSystemTime(mockDate);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should create initial state with correct structure', () => {
      const state = createInitialIndexState(testModelName);

      expect(state).toHaveProperty('version');
      expect(state).toHaveProperty('embeddingModel');
      expect(state).toHaveProperty('lastRebuild');
      expect(state).toHaveProperty('lastSync');
      expect(state).toHaveProperty('documentCount');
      expect(state).toHaveProperty('documents');
    });

    it('should use the current schema version', () => {
      const state = createInitialIndexState(testModelName);
      expect(state.version).toBe(INDEX_STATE_VERSION);
    });

    it('should set the embedding model from parameter', () => {
      const state = createInitialIndexState(testModelName);
      expect(state.embeddingModel).toBe(testModelName);
    });

    it('should set lastRebuild to current timestamp', () => {
      const state = createInitialIndexState(testModelName);
      expect(state.lastRebuild).toBe(mockDate.toISOString());
    });

    it('should set lastSync to current timestamp', () => {
      const state = createInitialIndexState(testModelName);
      expect(state.lastSync).toBe(mockDate.toISOString());
    });

    it('should initialize document count to zero', () => {
      const state = createInitialIndexState(testModelName);
      expect(state.documentCount).toBe(0);
    });

    it('should initialize documents as empty object', () => {
      const state = createInitialIndexState(testModelName);
      expect(state.documents).toEqual({});
    });

    it('should create valid ISO 8601 timestamps', () => {
      const state = createInitialIndexState(testModelName);

      // ISO 8601 format should be parseable
      expect(() => new Date(state.lastRebuild)).not.toThrow();
      expect(() => new Date(state.lastSync)).not.toThrow();

      // Should end with 'Z' for UTC
      expect(state.lastRebuild).toMatch(/Z$/);
      expect(state.lastSync).toMatch(/Z$/);
    });

    it('should work with different model names', () => {
      const models = [
        'Xenova/all-MiniLM-L6-v2',
        'custom/embedding-model',
        'test-model',
      ];

      for (const model of models) {
        const state = createInitialIndexState(model);
        expect(state.embeddingModel).toBe(model);
      }
    });

    it('should satisfy IndexState interface', () => {
      const state: IndexState = createInitialIndexState(testModelName);

      // TypeScript will catch interface violations at compile time
      // This test ensures the returned value is assignable to IndexState
      expect(state).toBeDefined();
    });
  });
});
