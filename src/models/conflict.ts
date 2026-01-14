/**
 * Conflict detection types and interfaces for Accrete CLI
 *
 * Feature: 006-decision-conflict-detection
 * Tasks: T002, T003, T004
 */

/**
 * Classification of conflict types
 */
export type ConflictType = 'semantic' | 'status' | 'structural' | 'scope';

/**
 * Impact level requiring different urgency of response
 */
export type ConflictSeverity = 'critical' | 'warning' | 'info';

/**
 * Types of resolution actions
 */
export type ResolutionAction =
  | 'supersede'
  | 'update_reference'
  | 'add_relationship'
  | 'modify_scope'
  | 'deprecate'
  | 'merge'
  | 'dismiss'
  | 'review'
  | 'remove_link'
  | 'restructure';

/**
 * Supporting data that justifies the conflict detection
 */
export interface ConflictEvidence {
  /** Semantic similarity score (0-1) for semantic/scope conflicts */
  similarityScore?: number;
  /** Common tags for scope conflicts */
  tagOverlap?: string[];
  /** Node IDs forming cycle for structural conflicts */
  cyclePath?: string[];
  /** Status of referenced decision for status conflicts */
  referencedStatus?: string;
  /** ID of decision that supersedes referenced one */
  supersedingDecision?: string;
  /** Pairs of contradicting phrases for semantic conflicts */
  contradictoryPhrases?: string[][];
}

/**
 * Suggested action to resolve a detected conflict
 */
export interface ConflictResolution {
  /** Resolution identifier (e.g., "res-1", "res-2") */
  id: string;
  /** Type of resolution action */
  action: ResolutionAction;
  /** Human-readable explanation */
  description: string;
  /** Decisions that would be modified */
  affectedDecisions: string[];
  /** CLI command to execute resolution (if applicable) */
  command?: string;
  /** Priority order (1 = highest) */
  priority: number;
}

/**
 * Represents a detected inconsistency between two or more decisions
 */
export interface Conflict {
  /** Unique identifier (format: conflict-{type}-{hash}) */
  id: string;
  /** Classification of conflict */
  type: ConflictType;
  /** Impact level */
  severity: ConflictSeverity;
  /** IDs of affected decisions (min 2) */
  decisions: string[];
  /** Main decision in conflict (usually newer) */
  primaryDecision: string;
  /** Conflicting decision (usually older/referenced) */
  secondaryDecision: string;
  /** Human-readable explanation of the conflict */
  description: string;
  /** Supporting data for the conflict */
  evidence: ConflictEvidence;
  /** Suggested actions to resolve */
  resolutions: ConflictResolution[];
  /** When conflict was detected */
  detectedAt: Date;
}

/**
 * Persisted record of a conflict explicitly dismissed by user
 */
export interface DismissedConflict {
  /** Same as original conflict ID */
  id: string;
  /** Conflict type */
  type: ConflictType;
  /** Affected decision IDs */
  decisions: string[];
  /** User identifier (if available) */
  dismissedBy?: string;
  /** Timestamp of dismissal */
  dismissedAt: Date;
  /** Reason for dismissal (min 10 chars) */
  justification: string;
  /** Optional expiry for temporary dismissal */
  expiresAt?: Date;
}

/**
 * Storage format for conflicts.yml
 */
export interface ConflictsStorage {
  dismissed: DismissedConflict[];
}

/**
 * Options for scanning all decisions
 */
export interface ScanOptions {
  /** Filter by severity level */
  severity?: ConflictSeverity;
  /** Filter by conflict type */
  type?: ConflictType;
  /** Include previously dismissed conflicts */
  includeDismissed?: boolean;
}

/**
 * Options for checking a specific decision
 */
export interface CheckOptions {
  /** Fail on any conflict (not just critical) */
  strict?: boolean;
  /** Semantic similarity threshold (0-1, default 0.85) */
  threshold?: number;
}

/**
 * Scan result summary
 */
export interface ScanSummary {
  /** Number of decisions scanned */
  decisionsScanned: number;
  /** Total conflicts found */
  conflictsFound: number;
  /** Breakdown by severity */
  bySeverity: Record<ConflictSeverity, number>;
  /** Breakdown by type */
  byType: Record<ConflictType, number>;
}

/**
 * Full scan result with summary and conflicts
 */
export interface ScanResult {
  summary: ScanSummary;
  conflicts: Conflict[];
}

/**
 * Service interface for conflict detection operations
 */
export interface IConflictService {
  /**
   * Scan all decisions for conflicts
   */
  scan(options?: ScanOptions): Promise<ScanResult>;

  /**
   * Check specific decision for conflicts
   */
  check(decisionId: string, options?: CheckOptions): Promise<Conflict[]>;

  /**
   * Dismiss a conflict with justification
   */
  dismiss(conflictId: string, reason: string, expiresAt?: Date): Promise<void>;

  /**
   * Get all dismissed conflicts
   */
  getDismissed(): Promise<DismissedConflict[]>;

  /**
   * Restore a dismissed conflict
   */
  restore(conflictId: string): Promise<void>;

  /**
   * Check if conflict is currently dismissed
   */
  isDismissed(conflictId: string): Promise<boolean>;
}

/**
 * Storage interface for dismissed conflicts
 */
export interface IDismissedStore {
  /**
   * Load all dismissed conflicts from storage
   */
  load(): Promise<DismissedConflict[]>;

  /**
   * Save a dismissed conflict
   */
  save(dismissed: DismissedConflict): Promise<void>;

  /**
   * Remove a dismissed conflict (restore it)
   */
  remove(conflictId: string): Promise<boolean>;

  /**
   * Check if a conflict is dismissed (and not expired)
   */
  isDismissed(conflictId: string): Promise<boolean>;

  /**
   * Get a specific dismissed conflict by ID
   */
  get(conflictId: string): Promise<DismissedConflict | null>;
}

/**
 * Conflict type display information
 */
export const CONFLICT_TYPE_INFO: Record<ConflictType, {
  name: string;
  description: string;
}> = {
  semantic: {
    name: 'Semantic Conflict',
    description: 'Contradictory technical positions detected',
  },
  status: {
    name: 'Status Conflict',
    description: 'Reference to deprecated/superseded decision',
  },
  structural: {
    name: 'Structural Conflict',
    description: 'Circular supersession or invalid graph structure',
  },
  scope: {
    name: 'Scope Conflict',
    description: 'Overlapping authority without explicit relationship',
  },
};

/**
 * Severity display information
 */
export const SEVERITY_INFO: Record<ConflictSeverity, {
  name: string;
  description: string;
  color: string;
}> = {
  critical: {
    name: 'CRITICAL',
    description: 'Immediate attention required',
    color: 'red',
  },
  warning: {
    name: 'WARNING',
    description: 'Should be addressed',
    color: 'yellow',
  },
  info: {
    name: 'INFO',
    description: 'Awareness item',
    color: 'blue',
  },
};

/**
 * Resolution action display information
 */
export const RESOLUTION_ACTION_INFO: Record<ResolutionAction, {
  name: string;
  description: string;
}> = {
  supersede: {
    name: 'Supersede',
    description: 'Create supersession relationship (newer supersedes older)',
  },
  update_reference: {
    name: 'Update Reference',
    description: 'Change reference to point to current decision',
  },
  add_relationship: {
    name: 'Add Relationship',
    description: 'Add explicit RELATES_TO relationship',
  },
  modify_scope: {
    name: 'Modify Scope',
    description: 'Narrow scope of one decision to avoid overlap',
  },
  deprecate: {
    name: 'Deprecate',
    description: 'Mark older decision as deprecated',
  },
  merge: {
    name: 'Merge',
    description: 'Combine decisions into single authoritative decision',
  },
  dismiss: {
    name: 'Dismiss',
    description: 'Acknowledge conflict as intentional',
  },
  review: {
    name: 'Review',
    description: 'Review referenced decision for potential update',
  },
  remove_link: {
    name: 'Remove Link',
    description: 'Remove a link to break a cycle',
  },
  restructure: {
    name: 'Restructure',
    description: 'Reorganize relationships to resolve structural issues',
  },
};

/**
 * Generate a conflict ID from type and decision IDs
 */
export function generateConflictId(type: ConflictType, decisions: string[]): string {
  const sortedDecisions = [...decisions].sort();
  const hash = sortedDecisions.join('-').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 8);
  return `conflict-${type}-${hash}`;
}

/**
 * Check if a conflict type is valid
 */
export function isValidConflictType(type: string): type is ConflictType {
  return ['semantic', 'status', 'structural', 'scope'].includes(type);
}

/**
 * Check if a severity level is valid
 */
export function isValidSeverity(severity: string): severity is ConflictSeverity {
  return ['critical', 'warning', 'info'].includes(severity);
}
