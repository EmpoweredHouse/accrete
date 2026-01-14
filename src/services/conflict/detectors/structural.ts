/**
 * Structural Conflict Detector
 *
 * Detects circular supersession chains and invalid graph structures.
 *
 * Feature: 006-decision-conflict-detection
 * Task: T019
 */

import type { DecisionNode } from '../../../models/decision-node.js';
import type {
  Conflict,
  ConflictEvidence,
  ConflictSeverity,
} from '../../../models/conflict.js';
import { generateConflictId } from '../../../models/conflict.js';
import type { CycleDetectionResult } from '../conflict-queries.js';

/**
 * Structural Conflict Detector implementation
 */
export class StructuralDetector {
  /**
   * Detect structural conflicts from cycle detection results
   *
   * @param cycles Results from ConflictQueries.detectSupersessionCycles()
   * @param decisions All decisions for context lookup
   * @returns Array of detected structural conflicts
   */
  detect(
    cycles: CycleDetectionResult[],
    decisions: DecisionNode[]
  ): Conflict[] {
    const conflicts: Conflict[] = [];
    const decisionMap = new Map(decisions.map(d => [d.id, d]));

    for (const cycle of cycles) {
      if (!cycle.hasCycle || cycle.cyclePath.length < 2) {
        continue;
      }

      // Get decisions involved in the cycle
      const involvedDecisions = cycle.cyclePath
        .filter(id => decisionMap.has(id))
        .map(id => decisionMap.get(id)!);

      if (involvedDecisions.length < 2) {
        continue;
      }

      const conflict = this.createCycleConflict(
        involvedDecisions,
        cycle.cyclePath
      );

      conflicts.push(conflict);
    }

    return conflicts;
  }

  /**
   * Detect structural conflicts involving a specific decision
   *
   * @param targetDecision The decision to check
   * @param cycles All cycle detection results
   * @param decisions All decisions for context lookup
   * @returns Array of detected structural conflicts involving the target
   */
  detectForDecision(
    targetDecision: DecisionNode,
    cycles: CycleDetectionResult[],
    decisions: DecisionNode[]
  ): Conflict[] {
    // Filter to cycles involving the target decision
    const relevant = cycles.filter(
      cycle => cycle.hasCycle && cycle.cyclePath.includes(targetDecision.id)
    );

    return this.detect(relevant, decisions);
  }

  /**
   * Create a structural conflict for a supersession cycle
   */
  private createCycleConflict(
    involvedDecisions: DecisionNode[],
    cyclePath: string[]
  ): Conflict {
    const severity = this.determineSeverity(involvedDecisions);

    // Use first two decisions as primary/secondary for the conflict
    const primary = involvedDecisions[0];
    const secondary = involvedDecisions[1];

    const evidence: ConflictEvidence = {
      cyclePath,
    };

    const description = this.generateDescription(cyclePath);

    return {
      id: generateConflictId('structural', cyclePath),
      type: 'structural',
      severity,
      decisions: cyclePath.filter((id, index) => cyclePath.indexOf(id) === index), // Unique IDs
      primaryDecision: primary.id,
      secondaryDecision: secondary.id,
      description,
      evidence,
      resolutions: [], // Will be filled by ResolutionGenerator
      detectedAt: new Date(),
    };
  }

  /**
   * Determine conflict severity for structural issues
   */
  private determineSeverity(involvedDecisions: DecisionNode[]): ConflictSeverity {
    // Per research.md severity matrix:
    // Structural conflicts are always critical or warning
    // Critical if any involved decision is accepted/active
    // Warning if all proposed

    const hasActive = involvedDecisions.some(
      d => d.status === 'accepted'
    );

    if (hasActive) {
      return 'critical';
    }

    // All proposed = warning
    return 'warning';
  }

  /**
   * Generate human-readable description for the conflict
   */
  private generateDescription(cyclePath: string[]): string {
    const cycleStr = cyclePath.join(' → ');

    return `Circular supersession detected: ${cycleStr}. ` +
      `A decision cannot be superseded by a chain that leads back to itself. ` +
      `This creates an invalid decision graph structure that must be resolved.`;
  }
}
