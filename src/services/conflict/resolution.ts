/**
 * Resolution Generator
 *
 * Generates actionable resolution suggestions for detected conflicts
 * based on conflict type and context.
 *
 * Feature: 006-decision-conflict-detection
 * Tasks: T038-T042
 */

import type { Conflict, ConflictResolution, ResolutionAction } from '../../models/conflict.js';

/**
 * Resolution Generator interface
 */
export interface IResolutionGenerator {
  /**
   * Generate resolution suggestions for a conflict
   *
   * @param conflict The conflict to generate resolutions for
   * @returns Array of resolution suggestions
   */
  generateResolutions(conflict: Conflict): ConflictResolution[];
}

/**
 * ResolutionGenerator implementation
 *
 * Generates context-aware resolution suggestions based on conflict type.
 */
export class ResolutionGenerator implements IResolutionGenerator {
  private resolutionCounter = 0;

  /**
   * Generate resolution suggestions for a conflict
   *
   * @param conflict The conflict to generate resolutions for
   * @returns Array of resolution suggestions
   */
  generateResolutions(conflict: Conflict): ConflictResolution[] {
    this.resolutionCounter = 0;

    switch (conflict.type) {
      case 'semantic':
        return this.generateSemanticResolutions(conflict);
      case 'status':
        return this.generateStatusResolutions(conflict);
      case 'structural':
        return this.generateStructuralResolutions(conflict);
      case 'scope':
        return this.generateScopeResolutions(conflict);
      default:
        return this.generateDefaultResolutions(conflict);
    }
  }

  /**
   * Create a resolution object with all required fields
   */
  private createResolution(
    action: ResolutionAction,
    description: string,
    command: string,
    priority: number,
    affectedDecisions: string[]
  ): ConflictResolution {
    this.resolutionCounter++;
    return {
      id: `res-${this.resolutionCounter}`,
      action,
      description,
      command,
      priority,
      affectedDecisions,
    };
  }

  /**
   * T039: Generate resolutions for semantic conflicts
   *
   * Semantic conflicts indicate decisions with similar content that may
   * have contradictory guidance. Resolutions focus on clarifying relationships.
   */
  private generateSemanticResolutions(conflict: Conflict): ConflictResolution[] {
    const resolutions: ConflictResolution[] = [];
    const { primaryDecision, secondaryDecision, evidence, decisions } = conflict;

    // If high similarity, suggest supersession
    if (evidence.similarityScore && evidence.similarityScore > 0.9) {
      resolutions.push(this.createResolution(
        'supersede',
        `If ${secondaryDecision} replaces ${primaryDecision}, mark ${primaryDecision} as superseded and add a SUPERSEDES relationship.`,
        `accrete decide update ${primaryDecision} --status superseded && accrete decide link ${secondaryDecision} supersedes ${primaryDecision}`,
        1,
        decisions
      ));
    }

    // Suggest modifying scope if contradictory phrases found
    if (evidence.contradictoryPhrases && evidence.contradictoryPhrases.length > 0) {
      resolutions.push(this.createResolution(
        'modify_scope',
        `Clarify the scope of each decision to eliminate contradictions. Consider adding context about when each applies.`,
        `accrete decide edit ${primaryDecision} --add-context`,
        2,
        [primaryDecision]
      ));

      resolutions.push(this.createResolution(
        'add_relationship',
        `Add a RELATES_TO relationship to explicitly acknowledge the connection between these decisions.`,
        `accrete decide link ${primaryDecision} relates-to ${secondaryDecision}`,
        3,
        decisions
      ));
    }

    // Always offer dismiss as last option
    resolutions.push(this.createResolution(
      'dismiss',
      `Dismiss this conflict if the similarity is intentional and acceptable. Requires justification.`,
      `accrete conflict dismiss ${conflict.id} --reason "<your justification>"`,
      resolutions.length + 1,
      []
    ));

    return resolutions;
  }

  /**
   * T040: Generate resolutions for status conflicts
   *
   * Status conflicts occur when active decisions reference deprecated
   * or superseded decisions. Resolution focuses on updating references.
   */
  private generateStatusResolutions(conflict: Conflict): ConflictResolution[] {
    const resolutions: ConflictResolution[] = [];
    const { primaryDecision, secondaryDecision, evidence } = conflict;

    // Primary resolution: update the reference
    if (evidence.supersedingDecision) {
      resolutions.push(this.createResolution(
        'update_reference',
        `Update ${primaryDecision} to reference ${evidence.supersedingDecision} instead of the superseded ${secondaryDecision}.`,
        `accrete decide edit ${primaryDecision} --replace-ref ${secondaryDecision}:${evidence.supersedingDecision}`,
        1,
        [primaryDecision]
      ));
    } else if (evidence.referencedStatus === 'deprecated') {
      resolutions.push(this.createResolution(
        'update_reference',
        `Remove the reference to deprecated ${secondaryDecision} from ${primaryDecision}, or document why it's still relevant.`,
        `accrete decide edit ${primaryDecision}`,
        1,
        [primaryDecision]
      ));
    }

    // Suggest reviewing the deprecated decision
    resolutions.push(this.createResolution(
      'review',
      `Review whether ${secondaryDecision} should remain ${evidence.referencedStatus} or if its guidance is still applicable.`,
      `accrete decide show ${secondaryDecision}`,
      2,
      [secondaryDecision]
    ));

    // Dismiss option
    resolutions.push(this.createResolution(
      'dismiss',
      `Dismiss if the reference to ${evidence.referencedStatus} decision is intentional (e.g., historical context).`,
      `accrete conflict dismiss ${conflict.id} --reason "<your justification>"`,
      3,
      []
    ));

    return resolutions;
  }

  /**
   * T041: Generate resolutions for structural conflicts
   *
   * Structural conflicts indicate circular supersession chains.
   * Resolution requires breaking the cycle.
   */
  private generateStructuralResolutions(conflict: Conflict): ConflictResolution[] {
    const resolutions: ConflictResolution[] = [];
    const { decisions, evidence } = conflict;

    // Primary resolution: remove one link in the cycle
    if (evidence.cyclePath && evidence.cyclePath.length >= 2) {
      const cyclePath = evidence.cyclePath;
      const lastDecision = cyclePath[cyclePath.length - 2]; // Decision before the duplicate
      const firstDecision = cyclePath[0];

      resolutions.push(this.createResolution(
        'remove_link',
        `Remove the SUPERSEDES relationship from ${lastDecision} to ${firstDecision} to break the cycle.`,
        `accrete decide unlink ${lastDecision} supersedes ${firstDecision}`,
        1,
        [lastDecision, firstDecision]
      ));

      // Alternative: restructure the supersession chain
      resolutions.push(this.createResolution(
        'restructure',
        `Review the supersession chain and restructure to eliminate the cycle: ${cyclePath.join(' -> ')}`,
        decisions.map(d => `accrete decide show ${d}`).join(' && '),
        2,
        decisions
      ));
    }

    // Dismiss option (less recommended for structural issues)
    resolutions.push(this.createResolution(
      'dismiss',
      `Dismiss this conflict only if the circular reference is intentional. This is usually not recommended for structural conflicts.`,
      `accrete conflict dismiss ${conflict.id} --reason "<your justification>"`,
      3,
      []
    ));

    return resolutions;
  }

  /**
   * T042: Generate resolutions for scope conflicts
   *
   * Scope conflicts indicate decisions with overlapping tags/areas
   * without explicit relationships. Resolution clarifies boundaries.
   */
  private generateScopeResolutions(conflict: Conflict): ConflictResolution[] {
    const resolutions: ConflictResolution[] = [];
    const { primaryDecision, secondaryDecision, evidence, decisions } = conflict;

    // Primary resolution: add explicit relationship
    resolutions.push(this.createResolution(
      'add_relationship',
      `Add a RELATES_TO relationship to explicitly document how ${primaryDecision} and ${secondaryDecision} relate to each other.`,
      `accrete decide link ${primaryDecision} relates-to ${secondaryDecision}`,
      1,
      decisions
    ));

    // If one should supersede the other
    resolutions.push(this.createResolution(
      'supersede',
      `If one decision replaces the other, establish a SUPERSEDES relationship and update statuses accordingly.`,
      `accrete decide link ${secondaryDecision} supersedes ${primaryDecision}`,
      2,
      decisions
    ));

    // Suggest scope modification
    if (evidence.tagOverlap && evidence.tagOverlap.length > 0) {
      const tags = evidence.tagOverlap.join(', ');
      resolutions.push(this.createResolution(
        'modify_scope',
        `Differentiate the scope of each decision. Both cover: ${tags}. Consider adding more specific tags or updating content to clarify boundaries.`,
        `accrete decide edit ${primaryDecision} --tags`,
        3,
        [primaryDecision]
      ));
    }

    // Dismiss option
    resolutions.push(this.createResolution(
      'dismiss',
      `Dismiss if the overlap is intentional and both decisions should coexist without explicit relationship.`,
      `accrete conflict dismiss ${conflict.id} --reason "<your justification>"`,
      4,
      []
    ));

    return resolutions;
  }

  /**
   * Generate default resolutions for unknown conflict types
   */
  private generateDefaultResolutions(conflict: Conflict): ConflictResolution[] {
    return [
      this.createResolution(
        'review',
        `Review the involved decisions to understand the conflict: ${conflict.decisions.join(', ')}`,
        conflict.decisions.map(d => `accrete decide show ${d}`).join(' && '),
        1,
        conflict.decisions
      ),
      this.createResolution(
        'dismiss',
        `Dismiss this conflict with appropriate justification.`,
        `accrete conflict dismiss ${conflict.id} --reason "<your justification>"`,
        2,
        []
      ),
    ];
  }
}
