/**
 * Semantic Conflict Detector
 *
 * Detects contradictory technical positions between decisions using:
 * - Embedding similarity (cosine similarity > 0.85)
 * - Keyword contradiction analysis
 *
 * Feature: 006-decision-conflict-detection
 * Task: T017
 */

import type { DecisionNode } from '../../../models/decision-node.js';
import type {
  Conflict,
  ConflictEvidence,
  ConflictSeverity,
} from '../../../models/conflict.js';
import { generateConflictId } from '../../../models/conflict.js';

/**
 * Contradiction patterns for keyword analysis
 */
const CONTRADICTION_PATTERNS: Array<[RegExp, RegExp]> = [
  [/\buse\s+(\w+)/gi, /\bavoid\s+(\w+)/gi],
  [/\bmust\s+(\w+)/gi, /\bmust\s+not\s+(\w+)/gi],
  [/\bshould\s+(\w+)/gi, /\bshould\s+not\s+(\w+)/gi],
  [/\brequire[sd]?\s+(\w+)/gi, /\bprohibit[sd]?\s+(\w+)/gi],
  [/\benable[sd]?\s+(\w+)/gi, /\bdisable[sd]?\s+(\w+)/gi],
  [/\ballow[sd]?\s+(\w+)/gi, /\bdisallow[sd]?\s+(\w+)/gi],
  [/\bprefer\s+(\w+)/gi, /\bavoid\s+(\w+)/gi],
  [/\badopt\s+(\w+)/gi, /\breject\s+(\w+)/gi],
];

/**
 * Options for semantic conflict detection
 */
export interface SemanticDetectorOptions {
  /** Similarity threshold for conflict detection (default: 0.85) */
  threshold?: number;
}

/**
 * Semantic Conflict Detector implementation
 */
export class SemanticDetector {
  private readonly threshold: number;

  constructor(options: SemanticDetectorOptions = {}) {
    this.threshold = options.threshold ?? 0.85;
  }

  /**
   * Detect semantic conflicts for a specific decision
   *
   * @param targetDecision The decision to check
   * @param allDecisions All decisions to compare against
   * @returns Array of detected semantic conflicts
   */
  detectForDecision(
    targetDecision: DecisionNode,
    allDecisions: DecisionNode[]
  ): Conflict[] {
    const conflicts: Conflict[] = [];

    // Skip decisions without vectors
    if (!targetDecision.vector) {
      return conflicts;
    }

    for (const other of allDecisions) {
      // Skip self and decisions without vectors
      if (other.id === targetDecision.id || !other.vector) {
        continue;
      }

      // Calculate similarity
      const similarity = this.cosineSimilarity(targetDecision.vector, other.vector);

      // Check if above threshold
      if (similarity >= this.threshold) {
        // Look for keyword contradictions
        const contradictions = this.findContradictions(
          targetDecision.content,
          other.content
        );

        // High similarity + contradictions = conflict
        // High similarity alone might just be related decisions
        if (contradictions.length > 0 || similarity >= 0.9) {
          const conflict = this.createConflict(
            targetDecision,
            other,
            similarity,
            contradictions
          );
          conflicts.push(conflict);
        }
      }
    }

    return conflicts;
  }

  /**
   * Detect semantic conflicts across all decisions
   *
   * @param decisions All decisions to analyze
   * @returns Array of detected semantic conflicts
   */
  detectAll(decisions: DecisionNode[]): Conflict[] {
    const conflicts: Conflict[] = [];
    const seen = new Set<string>();

    for (const decision of decisions) {
      const decisionConflicts = this.detectForDecision(decision, decisions);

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
   * Find keyword contradictions between two decision contents
   */
  private findContradictions(content1: string, content2: string): string[][] {
    const contradictions: string[][] = [];

    for (const [positivePattern, negativePattern] of CONTRADICTION_PATTERNS) {
      // Extract keywords from both patterns
      const positive1 = this.extractKeywords(content1, positivePattern);
      const negative2 = this.extractKeywords(content2, negativePattern);

      // Check for overlapping subjects
      for (const keyword of positive1) {
        if (negative2.has(keyword.toLowerCase())) {
          contradictions.push([
            `use ${keyword}`,
            `avoid ${keyword}`,
          ]);
        }
      }

      // Check reverse direction
      const positive2 = this.extractKeywords(content2, positivePattern);
      const negative1 = this.extractKeywords(content1, negativePattern);

      for (const keyword of positive2) {
        if (negative1.has(keyword.toLowerCase())) {
          // Avoid duplicates
          const existing = contradictions.some(
            c => c[0].includes(keyword) || c[1].includes(keyword)
          );
          if (!existing) {
            contradictions.push([
              `use ${keyword}`,
              `avoid ${keyword}`,
            ]);
          }
        }
      }
    }

    return contradictions;
  }

  /**
   * Extract keywords from content using a pattern
   */
  private extractKeywords(content: string, pattern: RegExp): Set<string> {
    const keywords = new Set<string>();
    // Reset reusable global regex state so cross-call detection is deterministic.
    pattern.lastIndex = 0;
    const matches = content.matchAll(pattern);

    for (const match of matches) {
      if (match[1]) {
        keywords.add(match[1].toLowerCase());
      }
    }

    return keywords;
  }

  /**
   * Create a conflict object from two conflicting decisions
   */
  private createConflict(
    primary: DecisionNode,
    secondary: DecisionNode,
    similarity: number,
    contradictions: string[][]
  ): Conflict {
    const severity = this.determineSeverity(primary, secondary);

    const evidence: ConflictEvidence = {
      similarityScore: similarity,
      contradictoryPhrases: contradictions.length > 0 ? contradictions : undefined,
    };

    const description = this.generateDescription(primary, secondary, similarity, contradictions);

    return {
      id: generateConflictId('semantic', [primary.id, secondary.id]),
      type: 'semantic',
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
    // Per research.md severity matrix
    const primaryActive = primary.status === 'accepted';
    const secondaryActive = secondary.status === 'accepted';

    // Both active = critical
    if (primaryActive && secondaryActive) {
      return 'critical';
    }

    // One active, one deprecated = warning
    if (primaryActive || secondaryActive) {
      return 'warning';
    }

    // Both proposed or other = info
    return 'info';
  }

  /**
   * Generate human-readable description for the conflict
   */
  private generateDescription(
    primary: DecisionNode,
    secondary: DecisionNode,
    similarity: number,
    contradictions: string[][]
  ): string {
    let description = `High semantic similarity (${(similarity * 100).toFixed(0)}%) detected between ${primary.id} and ${secondary.id}.`;

    if (contradictions.length > 0) {
      const examples = contradictions.slice(0, 2)
        .map(c => `"${c[0]}" vs "${c[1]}"`)
        .join(', ');
      description += ` Contradictory positions found: ${examples}.`;
    }

    description += ` Both decisions address similar topics but may have conflicting guidance.`;

    return description;
  }
}
