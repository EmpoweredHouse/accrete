/**
 * T008: IndexState interface for tracking index status
 *
 * Tracks the state of the semantic index for incremental updates.
 */

/**
 * Per-document tracking information
 */
export interface DocumentState {
  /** Decision ID */
  id: string;

  /** Content hash for change detection */
  contentHash: string;

  /** Timestamp of last indexing */
  indexedAt: string;
}

/**
 * Complete index state for persistence
 */
export interface IndexState {
  /** Schema version for migrations */
  version: string;

  /** Embedding model identifier */
  embeddingModel: string;

  /** Last full rebuild timestamp (ISO 8601) */
  lastRebuild: string;

  /** Last sync timestamp (ISO 8601) */
  lastSync: string;

  /** Total indexed documents */
  documentCount: number;

  /** Per-document tracking for change detection */
  documents: Record<string, DocumentState>;
}

/**
 * Current schema version
 */
export const INDEX_STATE_VERSION = '1.0.0';

/**
 * Default state file location
 */
export const INDEX_STATE_FILE = '.lancedb/_state.json';

/**
 * Create initial empty index state
 */
export function createInitialIndexState(embeddingModel: string): IndexState {
  return {
    version: INDEX_STATE_VERSION,
    embeddingModel,
    lastRebuild: new Date().toISOString(),
    lastSync: new Date().toISOString(),
    documentCount: 0,
    documents: {},
  };
}
