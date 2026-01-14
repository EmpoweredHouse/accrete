/**
 * Relationship types for Kuzu graph database
 *
 * Defines the edge types between Decision nodes.
 */

/**
 * Supported relationship types between decisions
 */
export type RelationshipType =
  | 'SUPERSEDES'   // Newer decision replaces older one
  | 'REFERENCES'   // Decision cites another inline
  | 'RELATES_TO'   // Thematic connection from Related Decisions section
  | 'ENABLES';     // Hierarchical: SDR -> PDR -> ADR

/**
 * All relationship types as an array (useful for iteration)
 */
export const RELATIONSHIP_TYPES: RelationshipType[] = [
  'SUPERSEDES',
  'REFERENCES',
  'RELATES_TO',
  'ENABLES',
];

/**
 * Source of relationship extraction
 */
export type RelationshipSource =
  | 'frontmatter'      // From YAML frontmatter (supersedes, superseded_by)
  | 'related_section'  // From ## Related Decisions section
  | 'content';         // From inline markdown links in body

/**
 * Represents a relationship/edge between two decisions
 */
export interface Relationship {
  /** Relationship type */
  type: RelationshipType;

  /** Source decision ID */
  from: string;

  /** Target decision ID */
  to: string;

  /** Where the relationship was extracted from */
  source?: RelationshipSource;
}

/**
 * Relationship with metadata from graph query results
 */
export interface RelationshipResult extends Relationship {
  /** Path length for multi-hop queries */
  depth?: number;

  /** Full path for chain/impact queries */
  path?: string[];
}

/**
 * Type hierarchy for ENABLES relationship inference
 * Higher types can enable lower types (SDR > PDR > ADR)
 */
export const TYPE_HIERARCHY: Record<string, number> = {
  sdr: 3,  // Strategic Decision Record (highest)
  pdr: 2,  // Product Decision Record
  adr: 1,  // Architecture Decision Record (lowest)
};

/**
 * Check if source type can enable target type
 * @param sourceType - Type of the source decision
 * @param targetType - Type of the target decision
 * @returns true if source can enable target (source is higher in hierarchy)
 */
export function canEnable(sourceType: string, targetType: string): boolean {
  const sourceLevel = TYPE_HIERARCHY[sourceType.toLowerCase()] ?? 0;
  const targetLevel = TYPE_HIERARCHY[targetType.toLowerCase()] ?? 0;
  return sourceLevel > targetLevel;
}
