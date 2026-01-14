/**
 * ConflictService - Main service for conflict detection and management
 *
 * Feature: 006-decision-conflict-detection
 * Tasks: T010, T021, T022
 */

import type { IKuzuService } from '../graph/kuzu-service.js';
import type { ConflictQueries } from './conflict-queries.js';
import type { DismissedStore } from './dismissed-store.js';
import { SemanticDetector } from './detectors/semantic.js';
import { StatusDetector } from './detectors/status.js';
import { StructuralDetector } from './detectors/structural.js';
import { ScopeDetector } from './detectors/scope.js';
import { ResolutionGenerator } from './resolution.js';
import type {
  Conflict,
  ConflictType,
  ConflictSeverity,
  DismissedConflict,
  ScanOptions,
  ScanResult,
  ScanSummary,
  CheckOptions,
  IConflictService,
} from '../../models/conflict.js';

/**
 * Dependencies for ConflictService
 */
export interface ConflictServiceDependencies {
  kuzuService: IKuzuService;
  conflictQueries: ConflictQueries;
  dismissedStore: DismissedStore;
}

/**
 * ConflictService implementation
 *
 * Orchestrates conflict detection across all detector types and manages
 * the conflict lifecycle including dismissal and restoration.
 */
export class ConflictService implements IConflictService {
  private readonly conflictQueries: ConflictQueries;
  private readonly dismissedStore: DismissedStore;

  // Detectors
  private readonly semanticDetector: SemanticDetector;
  private readonly statusDetector: StatusDetector;
  private readonly structuralDetector: StructuralDetector;
  private readonly scopeDetector: ScopeDetector;

  // Resolution generator
  private readonly resolutionGenerator: ResolutionGenerator;

  constructor(deps: ConflictServiceDependencies) {
    this.conflictQueries = deps.conflictQueries;
    this.dismissedStore = deps.dismissedStore;

    // Initialize detectors
    this.semanticDetector = new SemanticDetector();
    this.statusDetector = new StatusDetector();
    this.structuralDetector = new StructuralDetector();
    this.scopeDetector = new ScopeDetector();

    // Initialize resolution generator
    this.resolutionGenerator = new ResolutionGenerator();
  }

  /**
   * Scan all decisions for conflicts
   *
   * This is the main entry point for repository-wide conflict detection.
   * It runs all detectors and aggregates results.
   *
   * @param options Filtering and configuration options
   * @returns Scan result with summary and all detected conflicts
   */
  async scan(options?: ScanOptions): Promise<ScanResult> {
    const conflicts: Conflict[] = [];
    const decisions = await this.conflictQueries.getAllDecisions();

    // 1. Run semantic detector on all decision pairs
    if (!options?.type || options.type === 'semantic') {
      const decisionsWithVectors = await this.conflictQueries.getDecisionsWithVectors();
      const semanticConflicts = this.semanticDetector.detectAll(decisionsWithVectors);
      conflicts.push(...semanticConflicts);
    }

    // 2. Run status detector for deprecated references
    if (!options?.type || options.type === 'status') {
      const deprecatedRefs = await this.conflictQueries.findDeprecatedReferences();
      const statusConflicts = this.statusDetector.detect(deprecatedRefs, decisions);
      conflicts.push(...statusConflicts);
    }

    // 3. Run structural detector for cycles
    if (!options?.type || options.type === 'structural') {
      const cycles = await this.conflictQueries.detectSupersessionCycles();
      const structuralConflicts = this.structuralDetector.detect(cycles, decisions);
      conflicts.push(...structuralConflicts);
    }

    // 4. Run scope detector for tag overlap
    if (!options?.type || options.type === 'scope') {
      const scopeConflicts = await this.scopeDetector.detectAll(
        decisions,
        (id1, id2) => this.conflictQueries.hasRelationship(id1, id2)
      );
      conflicts.push(...scopeConflicts);
    }

    // Filter by severity if specified
    let filtered = conflicts;
    if (options?.severity) {
      filtered = filtered.filter(c => c.severity === options.severity);
    }

    // Filter out dismissed conflicts unless includeDismissed is true
    if (!options?.includeDismissed) {
      const activeConflicts: Conflict[] = [];
      for (const conflict of filtered) {
        if (!(await this.isDismissed(conflict.id))) {
          activeConflicts.push(conflict);
        }
      }
      filtered = activeConflicts;
    }

    // Generate resolutions for each conflict
    for (const conflict of filtered) {
      conflict.resolutions = this.resolutionGenerator.generateResolutions(conflict);
    }

    // Build summary
    const summary = this.buildSummary(decisions.length, filtered);

    return {
      summary,
      conflicts: filtered,
    };
  }

  /**
   * Check specific decision for conflicts
   *
   * Used for real-time conflict detection when creating or updating
   * a specific decision.
   *
   * @param decisionId ID of the decision to check
   * @param options Check configuration
   * @returns Array of detected conflicts involving this decision
   */
  async check(decisionId: string, options?: CheckOptions): Promise<Conflict[]> {
    const conflicts: Conflict[] = [];

    // Verify decision exists
    const decision = await this.conflictQueries.getDecision(decisionId);
    if (!decision) {
      throw new Error(`Decision not found: ${decisionId}`);
    }

    // Get all decisions for comparison
    const allDecisions = await this.conflictQueries.getAllDecisions();

    // Configure semantic threshold from options
    const semanticThreshold = options?.threshold ?? 0.85;
    const semanticDetector = new SemanticDetector({ threshold: semanticThreshold });

    // 1. Run semantic detector against this decision
    const semanticConflicts = semanticDetector.detectForDecision(decision, allDecisions);
    conflicts.push(...semanticConflicts);

    // 2. Check status conflicts for this decision's references
    const deprecatedRefs = await this.conflictQueries.findDeprecatedReferences();
    const statusConflicts = this.statusDetector.detectForDecision(
      decision,
      deprecatedRefs,
      allDecisions
    );
    conflicts.push(...statusConflicts);

    // 3. Check if this decision is involved in any cycles
    const cycles = await this.conflictQueries.detectSupersessionCycles();
    const structuralConflicts = this.structuralDetector.detectForDecision(
      decision,
      cycles,
      allDecisions
    );
    conflicts.push(...structuralConflicts);

    // 4. Check scope conflicts with other decisions
    const scopeConflicts = await this.scopeDetector.detectForDecision(
      decision,
      allDecisions,
      (id1, id2) => this.conflictQueries.hasRelationship(id1, id2)
    );
    conflicts.push(...scopeConflicts);

    // Filter out dismissed conflicts
    const activeConflicts: Conflict[] = [];
    for (const conflict of conflicts) {
      if (!(await this.isDismissed(conflict.id))) {
        activeConflicts.push(conflict);
      }
    }

    // Generate resolutions for each conflict
    for (const conflict of activeConflicts) {
      conflict.resolutions = this.resolutionGenerator.generateResolutions(conflict);
    }

    return activeConflicts;
  }

  /**
   * Dismiss a conflict with justification
   *
   * @param conflictId ID of the conflict to dismiss
   * @param reason Justification for dismissal (min 10 chars)
   * @param expiresAt Optional expiry date for temporary dismissal
   */
  async dismiss(conflictId: string, reason: string, expiresAt?: Date): Promise<void> {
    // Validate reason length
    if (reason.length < 10) {
      throw new Error('Dismissal reason must be at least 10 characters');
    }

    // Validate expiry is in the future
    if (expiresAt && expiresAt <= new Date()) {
      throw new Error('Expiry date must be in the future');
    }

    // Check if already dismissed
    const existing = await this.dismissedStore.get(conflictId);
    if (existing) {
      throw new Error(`Conflict ${conflictId} is already dismissed`);
    }

    // Parse conflict ID to extract type and decisions
    const parsed = this.parseConflictId(conflictId);

    const dismissed: DismissedConflict = {
      id: conflictId,
      type: parsed.type,
      decisions: parsed.decisions,
      dismissedAt: new Date(),
      justification: reason,
      expiresAt,
    };

    await this.dismissedStore.save(dismissed);
  }

  /**
   * Get all dismissed conflicts
   */
  async getDismissed(): Promise<DismissedConflict[]> {
    return this.dismissedStore.load();
  }

  /**
   * Restore a dismissed conflict (remove dismissal)
   *
   * @param conflictId ID of the conflict to restore
   */
  async restore(conflictId: string): Promise<void> {
    const removed = await this.dismissedStore.remove(conflictId);
    if (!removed) {
      throw new Error(`Conflict ${conflictId} is not dismissed`);
    }
  }

  /**
   * Check if conflict is currently dismissed
   *
   * Takes expiry into account - returns false if dismissal has expired.
   *
   * @param conflictId ID of the conflict to check
   */
  async isDismissed(conflictId: string): Promise<boolean> {
    return this.dismissedStore.isDismissed(conflictId);
  }

  /**
   * Build scan summary from conflicts
   */
  private buildSummary(decisionsScanned: number, conflicts: Conflict[]): ScanSummary {
    const bySeverity: Record<ConflictSeverity, number> = {
      critical: 0,
      warning: 0,
      info: 0,
    };

    const byType: Record<ConflictType, number> = {
      semantic: 0,
      status: 0,
      structural: 0,
      scope: 0,
    };

    for (const conflict of conflicts) {
      bySeverity[conflict.severity]++;
      byType[conflict.type]++;
    }

    return {
      decisionsScanned,
      conflictsFound: conflicts.length,
      bySeverity,
      byType,
    };
  }

  /**
   * Parse a conflict ID to extract type and decisions
   *
   * Format: conflict-{type}-{hash}
   */
  private parseConflictId(conflictId: string): { type: ConflictType; decisions: string[] } {
    const parts = conflictId.split('-');
    if (parts.length < 3 || parts[0] !== 'conflict') {
      throw new Error(`Invalid conflict ID format: ${conflictId}`);
    }

    const typeStr = parts[1];
    if (!['semantic', 'status', 'structural', 'scope'].includes(typeStr)) {
      throw new Error(`Invalid conflict type in ID: ${typeStr}`);
    }

    // We can't fully recover decisions from hash, but we can store the type
    // The actual decisions are stored in the dismissed record
    return {
      type: typeStr as ConflictType,
      decisions: [], // Will be filled when actually dismissing
    };
  }
}

/**
 * Factory function to create ConflictService with all dependencies
 */
export async function createConflictService(
  rootDir: string = process.cwd()
): Promise<ConflictService> {
  // Dynamic imports to avoid circular dependencies
  const { KuzuService } = await import('../graph/kuzu-service.js');
  const { ConflictQueries } = await import('./conflict-queries.js');
  const { DismissedStore } = await import('./dismissed-store.js');

  const kuzuService = new KuzuService(rootDir);
  await kuzuService.initialize();

  const conflictQueries = new ConflictQueries(kuzuService);
  const dismissedStore = new DismissedStore(rootDir);

  return new ConflictService({
    kuzuService,
    conflictQueries,
    dismissedStore,
  });
}
