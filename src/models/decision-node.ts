/**
 * DecisionNode interface for Kuzu graph database
 *
 * Represents a decision record as a graph node with properties
 * for both graph traversal and vector semantic search.
 */

import type { DecisionType, DecisionStatus } from './decision.js';

/**
 * Decision node for Kuzu graph database storage
 * Matches the schema in data-model.md
 */
export interface DecisionNode {
  /** Unique identifier (e.g., "ADR-001") - PRIMARY KEY */
  id: string;

  /** Decision type: "adr" | "pdr" | "sdr" */
  type: DecisionType;

  /** Human-readable title from frontmatter */
  title: string;

  /** Lifecycle status: proposed | accepted | deprecated | superseded */
  status: DecisionStatus;

  /** ISO 8601 date from frontmatter (e.g., "2025-01-12") */
  date: string;

  /** Full markdown body (for search context) */
  content: string;

  /** SHA-256 hash for change detection */
  contentHash: string;

  /** 384-dimension embedding vector for semantic search (or null if not embedded) */
  vector: number[] | null;

  /** ISO 8601 timestamp of last indexing */
  indexedAt: string;
}

/**
 * Input for creating/updating a decision node
 * Omits computed fields like indexedAt
 */
export interface DecisionNodeInput {
  id: string;
  type: DecisionType;
  title: string;
  status: DecisionStatus;
  date: string;
  content: string;
  contentHash: string;
  vector: number[] | null;
}

/**
 * Embedding vector dimensions for semantic search
 * Used by LocalEmbedder and Kuzu schema (all-MiniLM-L6-v2 produces 384-dim vectors)
 */
export const VECTOR_DIMENSIONS = 384;

/**
 * Decision node with relationship information for query results
 */
export interface DecisionNodeWithRelationships extends DecisionNode {
  /** IDs of decisions this one supersedes */
  supersedes: string[];
  /** IDs of decisions that supersede this one */
  supersededBy: string[];
  /** IDs of decisions this one references */
  references: string[];
  /** IDs of decisions that reference this one */
  referencedBy: string[];
  /** IDs of related decisions (bidirectional RELATES_TO) */
  relatedTo: string[];
  /** IDs of decisions this one enables */
  enables: string[];
  /** IDs of decisions that enable this one */
  enabledBy: string[];
}
