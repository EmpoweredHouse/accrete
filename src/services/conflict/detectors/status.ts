/**
 * Status Conflict Detector
 *
 * Detects references to deprecated or superseded decisions.
 *
 * Feature: 006-decision-conflict-detection
 * Task: T018
 */

import type { DecisionNode } from '../../../models/decision-node.js';
import type {
  Conflict,
  ConflictEvidence,
  ConflictSeverity,
} from '../../../models/conflict.js';
import { generateConflictId } from '../../../models/conflict.js';
import type { DeprecatedReferenceResult } from '../conflict-queries.js';

/**
 * Status Conflict Detector implementation
 */
export class StatusDetector {
  /**
   * Detect status conflicts from deprecated reference results
   *
   * @param deprecatedReferences Results from ConflictQueries.findDeprecatedReferences()
   * @param decisions All decisions for context lookup
   * @returns Array of detected status conflicts
   */
  detect(
    deprecatedReferences: DeprecatedReferenceResult[],
    decisions: DecisionNode[]
  ): Conflict[] {
    const conflicts: Conflict[] = [];
    const decisionMap = new Map(decisions.map(d => [d.id, d]));

    for (const ref of deprecatedReferences) {
      const referencingDecision = decisionMap.get(ref.referencingDecision);
      const referencedDecision = decisionMap.get(ref.referencedDecision);

      if (!referencingDecision || !referencedDecision) {
        continue;
      }

      const conflict = this.createConflict(
        referencingDecision,
        referencedDecision,
        ref.referencedStatus,
        ref.supersedingDecision
      );

      conflicts.push(conflict);
    }

    return conflicts;
  }

  /**
   * Detect status conflicts for a specific decision
   *
   * @param targetDecision The decision to check
   * @param deprecatedReferences All deprecated reference results
   * @param decisions All decisions for context lookup
   * @returns Array of detected status conflicts involving the target
   */
  detectForDecision(
    targetDecision: DecisionNode,
    deprecatedReferences: DeprecatedReferenceResult[],
    decisions: DecisionNode[]
  ): Conflict[] {
    // Filter to references involving the target decision
    const relevant = deprecatedReferences.filter(
      ref => ref.referencingDecision === targetDecision.id
    );

    return this.detect(relevant, decisions);
  }

  /**
   * Create a status conflict object
   */
  private createConflict(
    referencing: DecisionNode,
    referenced: DecisionNode,
    referencedStatus: string,
    supersedingDecision?: string
  ): Conflict {
    const severity = this.determineSeverity(referencing, referencedStatus);

    const evidence: ConflictEvidence = {
      referencedStatus,
      supersedingDecision,
    };

    const description = this.generateDescription(
      referencing,
      referenced,
      referencedStatus,
      supersedingDecision
    );

    return {
      id: generateConflictId('status', [referencing.id, referenced.id]),
      type: 'status',
      severity,
      decisions: [referencing.id, referenced.id],
      primaryDecision: referencing.id,
      secondaryDecision: referenced.id,
      description,
      evidence,
      resolutions: [], // Will be filled by ResolutionGenerator
      detectedAt: new Date(),
    };
  }

  /**
   * Determine conflict severity based on decision statuses
   */
  private determineSeverity(
    referencing: DecisionNode,
    referencedStatus: string
  ): ConflictSeverity {
    // Per research.md severity matrix:
    // Active → Deprecated: Warning
    // Active → Superseded: Warning
    // Any → Proposed: Info

    if (referencing.status === 'accepted') {
      if (referencedStatus === 'deprecated' || referencedStatus === 'superseded') {
        return 'warning';
      }
    }

    // Proposed referencing anything problematic is just info
    if (referencing.status === 'proposed') {
      return 'info';
    }

    return 'info';
  }

  /**
   * Generate human-readable description for the conflict
   */
  private generateDescription(
    referencing: DecisionNode,
    referenced: DecisionNode,
    referencedStatus: string,
    supersedingDecision?: string
  ): string {
    let description = `${referencing.id} references ${referenced.id} which is ${referencedStatus}.`;

    if (supersedingDecision) {
      description += ` It has been superseded by ${supersedingDecision}.`;
    }

    if (referencedStatus === 'deprecated') {
      description += ` Consider updating the reference or documenting why the deprecated decision is still relevant.`;
    } else if (referencedStatus === 'superseded') {
      description += ` Consider updating the reference to point to the superseding decision instead.`;
    }

    return description;
  }
}
