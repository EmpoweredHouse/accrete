/**
 * Decision record types and interfaces for Accrete CLI
 */

// T009: Decision type enumeration
export type DecisionType = 'adr' | 'pdr' | 'sdr';

// T009: Decision lifecycle status
export type DecisionStatus = 'proposed' | 'accepted' | 'deprecated' | 'superseded';

// Decision type metadata
export const DECISION_TYPE_INFO: Record<DecisionType, {
  name: string;
  description: string;
  templateFile: string;
}> = {
  adr: {
    name: 'Architecture Decision Record',
    description: 'Technical and architectural decisions',
    templateFile: 'adr-template.md',
  },
  pdr: {
    name: 'Product Decision Record',
    description: 'Product and feature decisions',
    templateFile: 'pdr-template.md',
  },
  sdr: {
    name: 'Strategy Decision Record',
    description: 'Business and strategy decisions',
    templateFile: 'sdr-template.md',
  },
};

// Valid decision types for validation
export const VALID_DECISION_TYPES: DecisionType[] = ['adr', 'pdr', 'sdr'];

// T010: YAML frontmatter structure for decision records
export interface DecisionFrontmatter {
  type: DecisionType;
  number: number;
  title: string;
  status: DecisionStatus;
  date: string; // ISO 8601 format (YYYY-MM-DD)
  authors: string[];
  supersedes?: string;
  superseded_by?: string;
  tags: string[];
}

// T011: Complete decision record with content
export interface DecisionRecord {
  frontmatter: DecisionFrontmatter;
  content: string;
  filepath: string;
}

/**
 * Check if a string is a valid decision type
 */
export function isValidDecisionType(type: string): type is DecisionType {
  return VALID_DECISION_TYPES.includes(type as DecisionType);
}

/**
 * Get the directory name for a decision type
 */
export function getDecisionTypeDir(type: DecisionType): string {
  return type; // adr, pdr, sdr are already lowercase
}

/**
 * Get the filename prefix for a decision type (uppercase)
 */
export function getDecisionTypePrefix(type: DecisionType): string {
  return type.toUpperCase(); // ADR, PDR, SDR
}
