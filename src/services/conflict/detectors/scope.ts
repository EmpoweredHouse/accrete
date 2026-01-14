/**
 * Scope Conflict Detector
 *
 * Detects overlapping authority between decisions without explicit relationships,
 * using tag overlap and semantic similarity.
 *
 * Feature: 006-decision-conflict-detection
 * Task: T020
 */

import type { DecisionNode } from '../../../models/decision-node.js';
import type {
  Conflict,
  ConflictEvidence,
  ConflictSeverity,
} from '../../../models/conflict.js';
import { generateConflictId } from '../../../models/conflict.js';

/**
 * Options for scope conflict detection
 */
export interface ScopeDetectorOptions {
  /** Minimum tag overlap percentage to consider (default: 0.5 = 50%) */
  tagOverlapThreshold?: number;
  /** Semantic similarity threshold when tags overlap (default: 0.7) */
  similarityThreshold?: number;
}


/**
 * Scope Conflict Detector implementation
 */
export class ScopeDetector {
  private readonly tagOverlapThreshold: number;
  private readonly similarityThreshold: number;

  constructor(options: ScopeDetectorOptions = {}) {
    this.tagOverlapThreshold = options.tagOverlapThreshold ?? 0.5;
    this.similarityThreshold = options.similarityThreshold ?? 0.7;
  }

  /**
   * Detect scope conflicts for a specific decision
   *
   * @param targetDecision The decision to check
   * @param allDecisions All decisions to compare against
   * @param hasRelationship Function to check if two decisions have an explicit relationship
   * @returns Array of detected scope conflicts
   */
  async detectForDecision(
    targetDecision: DecisionNode,
    allDecisions: DecisionNode[],
    hasRelationship: (id1: string, id2: string) => Promise<boolean>
  ): Promise<Conflict[]> {
    const conflicts: Conflict[] = [];

    // Extract tags from target decision
    const targetTags = this.extractTags(targetDecision);
    if (targetTags.length === 0) {
      return conflicts;
    }

    for (const other of allDecisions) {
      // Skip self
      if (other.id === targetDecision.id) {
        continue;
      }

      // Skip deprecated/superseded decisions
      if (other.status === 'deprecated' || other.status === 'superseded') {
        continue;
      }

      // Extract tags from other decision
      const otherTags = this.extractTags(other);
      if (otherTags.length === 0) {
        continue;
      }

      // Calculate tag overlap
      const commonTags = this.findCommonTags(targetTags, otherTags);
      const overlapPercentage = this.calculateOverlapPercentage(
        commonTags.length,
        targetTags.length,
        otherTags.length
      );

      // Check if overlap exceeds threshold
      if (overlapPercentage >= this.tagOverlapThreshold) {
        // Check if there's an explicit relationship
        const hasExplicitRelationship = await hasRelationship(targetDecision.id, other.id);

        if (!hasExplicitRelationship) {
          // Calculate semantic similarity if vectors available
          let similarity = 0;
          if (targetDecision.vector && other.vector) {
            similarity = this.cosineSimilarity(targetDecision.vector, other.vector);
          }

          // High tag overlap without relationship = potential scope conflict
          // Even higher confidence if semantic similarity is high
          if (similarity >= this.similarityThreshold || overlapPercentage >= 0.7) {
            const conflict = this.createConflict(
              targetDecision,
              other,
              commonTags,
              overlapPercentage,
              similarity
            );
            conflicts.push(conflict);
          }
        }
      }
    }

    return conflicts;
  }

  /**
   * Detect scope conflicts across all decisions
   *
   * @param decisions All decisions to analyze
   * @param hasRelationship Function to check if two decisions have an explicit relationship
   * @returns Array of detected scope conflicts
   */
  async detectAll(
    decisions: DecisionNode[],
    hasRelationship: (id1: string, id2: string) => Promise<boolean>
  ): Promise<Conflict[]> {
    const conflicts: Conflict[] = [];
    const seen = new Set<string>();

    for (const decision of decisions) {
      const decisionConflicts = await this.detectForDecision(
        decision,
        decisions,
        hasRelationship
      );

      for (const conflict of decisionConflicts) {
        // Avoid duplicate conflicts (A vs B and B vs A)
        const key = [...conflict.decisions].sort().join(':');
        if (!seen.has(key)) {
          seen.add(key);
          conflicts.push(conflict);
        }
      }
    }

    return conflicts;
  }

  /**
   * Extract tags from a decision's content
   * Tags are stored in YAML frontmatter
   */
  private extractTags(decision: DecisionNode): string[] {
    const content = decision.content;

    // Try array format: tags: [tag1, tag2]
    const arrayMatch = content.match(/^tags:\s*\[(.*?)\]/m);
    if (arrayMatch) {
      return arrayMatch[1]
        .split(',')
        .map(t => t.trim().replace(/['"]/g, '').toLowerCase())
        .filter(t => t.length > 0);
    }

    // Try list format: tags:\n  - tag1\n  - tag2
    const listMatch = content.match(/^tags:\s*\n((?:\s*-\s*.+\n?)+)/m);
    if (listMatch) {
      return listMatch[1]
        .split('\n')
        .map(t => t.replace(/^\s*-\s*/, '').trim().replace(/['"]/g, '').toLowerCase())
        .filter(t => t.length > 0);
    }

    return [];
  }

  /**
   * Find common tags between two tag arrays
   */
  private findCommonTags(tags1: string[], tags2: string[]): string[] {
    const set2 = new Set(tags2);
    return tags1.filter(t => set2.has(t));
  }

  /**
   * Calculate overlap percentage (Jaccard-inspired)
   * Uses the smaller set as the denominator
   */
  private calculateOverlapPercentage(
    commonCount: number,
    count1: number,
    count2: number
  ): number {
    const minCount = Math.min(count1, count2);
    if (minCount === 0) return 0;
    return commonCount / minCount;
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    if (normA === 0 || normB === 0) return 0;

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  /**
   * Create a scope conflict object
   */
  private createConflict(
    primary: DecisionNode,
    secondary: DecisionNode,
    commonTags: string[],
    overlapPercentage: number,
    similarity: number
  ): Conflict {
    const severity = this.determineSeverity(primary, secondary);

    const evidence: ConflictEvidence = {
      tagOverlap: commonTags,
      similarityScore: similarity > 0 ? similarity : undefined,
    };

    const description = this.generateDescription(
      primary,
      secondary,
      commonTags,
      overlapPercentage
    );

    return {
      id: generateConflictId('scope', [primary.id, secondary.id]),
      type: 'scope',
      severity,
      decisions: [primary.id, secondary.id],
      primaryDecision: primary.id,
      secondaryDecision: secondary.id,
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
    primary: DecisionNode,
    secondary: DecisionNode
  ): ConflictSeverity {
    // Per research.md severity matrix:
    // Active-Active scope overlap = Warning
    // Active-Deprecated = Info
    // Proposed-Any = Info

    const primaryActive = primary.status === 'accepted';
    const secondaryActive = secondary.status === 'accepted';

    if (primaryActive && secondaryActive) {
      return 'warning';
    }

    return 'info';
  }

  /**
   * Generate human-readable description for the conflict
   */
  private generateDescription(
    primary: DecisionNode,
    secondary: DecisionNode,
    commonTags: string[],
    overlapPercentage: number
  ): string {
    const percentStr = Math.round(overlapPercentage * 100);
    const tagsStr = commonTags.slice(0, 3).join(', ');

    return `${primary.id} and ${secondary.id} have ${percentStr}% tag overlap (${tagsStr}) ` +
      `but no explicit relationship. They may address overlapping concerns without clear delineation. ` +
      `Consider adding a RELATES_TO relationship or clarifying their scope boundaries.`;
  }
}
