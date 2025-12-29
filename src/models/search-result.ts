/**
 * T007: SearchResult interface for search responses
 *
 * Represents a search result returned to the user.
 */

import type { DecisionType } from './decision.js';

/**
 * Search result with similarity score and excerpt
 */
export interface SearchResult {
  /** Decision identifier */
  id: string;

  /** File path for navigation */
  path: string;

  /** Decision type */
  type: DecisionType;

  /** Title for display */
  title: string;

  /** Lifecycle status */
  status: string;

  /** Similarity score (0.0 to 1.0) */
  score: number;

  /** Brief excerpt or summary */
  excerpt: string;
}

/**
 * Search options for configuring search behavior
 */
export interface SearchOptions {
  /** Minimum similarity threshold (0.0 to 1.0, default: 0.7) */
  threshold?: number;

  /** Maximum results to return (default: 10) */
  limit?: number;

  /** Filter by decision types */
  types?: DecisionType[];

  /** Filter by status */
  statuses?: string[];

  /** Include full content in results */
  includeContent?: boolean;
}

/**
 * Default search options
 */
export const DEFAULT_SEARCH_OPTIONS: Required<SearchOptions> = {
  threshold: 0.7,
  limit: 10,
  types: [],
  statuses: [],
  includeContent: false,
};
