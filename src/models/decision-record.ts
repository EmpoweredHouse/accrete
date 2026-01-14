/**
 * T005: DecisionRecord interface for semantic indexing
 *
 * Represents a parsed decision record from the filesystem.
 * This extends the existing DecisionFrontmatter with full content for indexing.
 */

import type { DecisionType, DecisionStatus } from './decision.js';

/**
 * Complete decision record with content for semantic indexing
 */
export interface DecisionRecord {
  /** Unique identifier from frontmatter (e.g., "ADR-001") */
  id: string;

  /** Relative path from repo root (e.g., ".decisions/adr/ADR-001-title.md") */
  path: string;

  /** Decision type */
  type: DecisionType;

  /** Title from frontmatter or first heading */
  title: string;

  /** Lifecycle status */
  status: DecisionStatus;

  /** Creation or last significant update date (ISO 8601) */
  date: string;

  /** Authors from frontmatter */
  authors: string[];

  /** Tags for categorization */
  tags: string[];

  /** Full markdown content (body after frontmatter) */
  content: string;

  /** Reference to superseding decision if deprecated/superseded */
  supersededBy?: string;

  /** ID of decision this one supersedes (from frontmatter) */
  supersedes?: string;
}
