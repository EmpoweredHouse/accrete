/**
 * T006: DecisionVector interface for LanceDB storage
 *
 * Represents an indexed decision record in LanceDB.
 */

import type { DecisionType } from './decision.js';

/**
 * Decision record with embedding vector for LanceDB storage
 */
export interface DecisionVector {
  /** Unique identifier matching DecisionRecord.id */
  id: string;

  /** File path for reference */
  path: string;

  /** Decision type for filtering */
  type: DecisionType;

  /** Title for display */
  title: string;

  /** Status for filtering */
  status: string;

  /** Date for sorting/filtering (ISO 8601) */
  date: string;

  /** Full content for context display */
  content: string;

  /** SHA-256 hash of content for change detection */
  contentHash: string;

  /** 384-dimensional embedding vector */
  vector: number[];

  /** Timestamp of last indexing (ISO 8601) */
  indexedAt: string;
}

/**
 * LanceDB table schema definition
 *
 * Table: decisions
 * - id: string (primary key)
 * - path: string
 * - type: string
 * - title: string
 * - status: string
 * - date: string
 * - content: string
 * - contentHash: string
 * - vector: fixed_size_list<float32>[384]
 * - indexedAt: string
 */
export const DECISIONS_TABLE_NAME = 'decisions';
export const VECTOR_DIMENSIONS = 384;
