/**
 * ConflictQueries - Graph queries for conflict detection
 *
 * Feature: 006-decision-conflict-detection
 * Tasks: T007, T008, T009
 */

import type { IKuzuService } from '../graph/kuzu-service.js';
import type { DecisionNode } from '../../models/decision-node.js';

/**
 * Result of cycle detection
 */
export interface CycleDetectionResult {
  hasCycle: boolean;
  cyclePath: string[];
}

/**
 * Result of deprecated reference detection
 */
export interface DeprecatedReferenceResult {
  /** Decision that has the reference */
  referencingDecision: string;
  /** Decision being referenced (deprecated or superseded) */
  referencedDecision: string;
  /** Status of the referenced decision */
  referencedStatus: string;
  /** ID of decision that supersedes the referenced one (if any) */
  supersedingDecision?: string;
}

/**
 * Result of tag overlap detection
 */
export interface TagOverlapResult {
  decision1: string;
  decision2: string;
  commonTags: string[];
  overlapPercentage: number;
}

/**
 * Interface for conflict-related queries
 */
export interface IConflictQueries {
  /** Detect cycles in SUPERSEDES relationships */
  detectSupersessionCycles(): Promise<CycleDetectionResult[]>;

  /** Find references to deprecated/superseded decisions */
  findDeprecatedReferences(): Promise<DeprecatedReferenceResult[]>;

  /** Get all decisions with their vectors for semantic analysis */
  getDecisionsWithVectors(): Promise<DecisionNode[]>;

  /** Get decision by ID */
  getDecision(id: string): Promise<DecisionNode | null>;

  /** Get all decisions */
  getAllDecisions(): Promise<DecisionNode[]>;
}

/**
 * ConflictQueries implementation
 */
export class ConflictQueries implements IConflictQueries {
  constructor(private readonly kuzuService: IKuzuService) {}

  /**
   * T008: Detect cycles in SUPERSEDES relationships
   *
   * Uses BFS/DFS traversal with visited tracking to find circular supersession chains.
   * A cycle indicates a structural conflict where A supersedes B supersedes ... supersedes A.
   */
  async detectSupersessionCycles(): Promise<CycleDetectionResult[]> {
    const cycles: CycleDetectionResult[] = [];
    const decisions = await this.getAllDecisions();
    const globalVisited = new Set<string>();

    for (const decision of decisions) {
      // Skip if already processed in another cycle path
      if (globalVisited.has(decision.id)) {
        continue;
      }

      const cycleResult = await this.followSupersessionChain(decision.id, new Set());

      if (cycleResult.hasCycle) {
        cycles.push(cycleResult);

        // Mark all nodes in the cycle as visited
        for (const nodeId of cycleResult.cyclePath) {
          globalVisited.add(nodeId);
        }
      }
    }

    return cycles;
  }

  /**
   * Follow the supersession chain from a decision looking for cycles
   */
  private async followSupersessionChain(
    decisionId: string,
    visited: Set<string>,
    path: string[] = []
  ): Promise<CycleDetectionResult> {
    // Check if we've found a cycle
    if (visited.has(decisionId)) {
      // Find where the cycle starts
      const cycleStartIndex = path.indexOf(decisionId);
      const cyclePath = path.slice(cycleStartIndex);
      cyclePath.push(decisionId); // Close the cycle

      return {
        hasCycle: true,
        cyclePath,
      };
    }

    // Mark as visited and add to path
    visited.add(decisionId);
    path.push(decisionId);

    // Find decisions that this one supersedes (outgoing SUPERSEDES edges)
    const supersedesQuery = `
      MATCH (d:Decision {id: $id})-[:SUPERSEDES]->(superseded:Decision)
      RETURN superseded.id AS id
    `;

    const rows = await this.kuzuService.query<{ id: string }>(supersedesQuery, { id: decisionId });

    // Recursively check each superseded decision
    for (const row of rows) {
      const result = await this.followSupersessionChain(row.id, visited, [...path]);
      if (result.hasCycle) {
        return result;
      }
    }

    // Also check incoming SUPERSEDES edges (decisions that supersede this one)
    const supersededByQuery = `
      MATCH (d:Decision {id: $id})<-[:SUPERSEDES]-(superseding:Decision)
      RETURN superseding.id AS id
    `;

    const incomingRows = await this.kuzuService.query<{ id: string }>(supersededByQuery, { id: decisionId });

    for (const row of incomingRows) {
      // Only follow if not already visited to avoid infinite loops in acyclic graphs
      if (!visited.has(row.id)) {
        const result = await this.followSupersessionChain(row.id, new Set(visited), [...path]);
        if (result.hasCycle) {
          return result;
        }
      }
    }

    return { hasCycle: false, cyclePath: [] };
  }

  /**
   * T009: Find references to deprecated/superseded decisions
   *
   * Detects status conflicts where an active decision references
   * a decision that has been deprecated or superseded.
   */
  async findDeprecatedReferences(): Promise<DeprecatedReferenceResult[]> {
    const results: DeprecatedReferenceResult[] = [];

    // Find all REFERENCES relationships where the target is deprecated or superseded
    const query = `
      MATCH (referencing:Decision)-[:REFERENCES]->(referenced:Decision)
      WHERE referenced.status = 'deprecated' OR referenced.status = 'superseded'
      RETURN referencing.id AS referencingId,
             referenced.id AS referencedId,
             referenced.status AS referencedStatus
    `;

    const rows = await this.kuzuService.query<{
      referencingId: string;
      referencedId: string;
      referencedStatus: string;
    }>(query);

    for (const row of rows) {
      const result: DeprecatedReferenceResult = {
        referencingDecision: row.referencingId,
        referencedDecision: row.referencedId,
        referencedStatus: row.referencedStatus,
      };

      // If superseded, find what supersedes it
      if (row.referencedStatus === 'superseded') {
        const supersedingQuery = `
          MATCH (superseding:Decision)-[:SUPERSEDES]->(d:Decision {id: $id})
          RETURN superseding.id AS id
          LIMIT 1
        `;

        const supersedingRows = await this.kuzuService.query<{ id: string }>(
          supersedingQuery,
          { id: row.referencedId }
        );

        if (supersedingRows.length > 0) {
          result.supersedingDecision = supersedingRows[0].id;
        }
      }

      results.push(result);
    }

    // Also check for RELATES_TO relationships to deprecated decisions
    const relatesToQuery = `
      MATCH (referencing:Decision)-[:RELATES_TO]-(referenced:Decision)
      WHERE (referenced.status = 'deprecated' OR referenced.status = 'superseded')
        AND referencing.status <> 'deprecated' AND referencing.status <> 'superseded'
      RETURN DISTINCT referencing.id AS referencingId,
             referenced.id AS referencedId,
             referenced.status AS referencedStatus
    `;

    const relatesToRows = await this.kuzuService.query<{
      referencingId: string;
      referencedId: string;
      referencedStatus: string;
    }>(relatesToQuery);

    for (const row of relatesToRows) {
      // Avoid duplicates
      const exists = results.some(
        r => r.referencingDecision === row.referencingId &&
             r.referencedDecision === row.referencedId
      );

      if (!exists) {
        const result: DeprecatedReferenceResult = {
          referencingDecision: row.referencingId,
          referencedDecision: row.referencedId,
          referencedStatus: row.referencedStatus,
        };

        if (row.referencedStatus === 'superseded') {
          const supersedingQuery = `
            MATCH (superseding:Decision)-[:SUPERSEDES]->(d:Decision {id: $id})
            RETURN superseding.id AS id
            LIMIT 1
          `;

          const supersedingRows = await this.kuzuService.query<{ id: string }>(
            supersedingQuery,
            { id: row.referencedId }
          );

          if (supersedingRows.length > 0) {
            result.supersedingDecision = supersedingRows[0].id;
          }
        }

        results.push(result);
      }
    }

    return results;
  }

  /**
   * Get all decisions with their vectors for semantic analysis
   */
  async getDecisionsWithVectors(): Promise<DecisionNode[]> {
    const query = `
      MATCH (d:Decision)
      WHERE d.vector IS NOT NULL
      RETURN d.id AS id, d.type AS type, d.title AS title, d.status AS status,
             d.date AS date, d.content AS content, d.contentHash AS contentHash,
             d.vector AS vector, d.indexedAt AS indexedAt
    `;

    const rows = await this.kuzuService.query<{
      id: string;
      type: string;
      title: string;
      status: string;
      date: string;
      content: string;
      contentHash: string;
      vector: number[];
      indexedAt: string;
    }>(query);

    return rows.map(row => ({
      id: row.id,
      type: row.type,
      title: row.title,
      status: row.status,
      date: row.date,
      content: row.content,
      contentHash: row.contentHash,
      vector: row.vector,
      indexedAt: row.indexedAt,
    } as DecisionNode));
  }

  /**
   * Get a decision by ID
   */
  async getDecision(id: string): Promise<DecisionNode | null> {
    const query = `
      MATCH (d:Decision {id: $id})
      RETURN d.id AS id, d.type AS type, d.title AS title, d.status AS status,
             d.date AS date, d.content AS content, d.contentHash AS contentHash,
             d.vector AS vector, d.indexedAt AS indexedAt
    `;

    const rows = await this.kuzuService.query<{
      id: string;
      type: string;
      title: string;
      status: string;
      date: string;
      content: string;
      contentHash: string;
      vector: number[] | null;
      indexedAt: string;
    }>(query, { id });

    if (rows.length === 0) {
      return null;
    }

    const row = rows[0];
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      status: row.status,
      date: row.date,
      content: row.content,
      contentHash: row.contentHash,
      vector: row.vector,
      indexedAt: row.indexedAt,
    } as DecisionNode;
  }

  /**
   * Get all decisions
   */
  async getAllDecisions(): Promise<DecisionNode[]> {
    const query = `
      MATCH (d:Decision)
      RETURN d.id AS id, d.type AS type, d.title AS title, d.status AS status,
             d.date AS date, d.content AS content, d.contentHash AS contentHash,
             d.vector AS vector, d.indexedAt AS indexedAt
      ORDER BY d.id
    `;

    const rows = await this.kuzuService.query<{
      id: string;
      type: string;
      title: string;
      status: string;
      date: string;
      content: string;
      contentHash: string;
      vector: number[] | null;
      indexedAt: string;
    }>(query);

    return rows.map(row => ({
      id: row.id,
      type: row.type,
      title: row.title,
      status: row.status,
      date: row.date,
      content: row.content,
      contentHash: row.contentHash,
      vector: row.vector,
      indexedAt: row.indexedAt,
    } as DecisionNode));
  }

  /**
   * Check if a relationship exists between two decisions
   */
  async hasRelationship(fromId: string, toId: string): Promise<boolean> {
    const query = `
      MATCH (a:Decision {id: $from})-[r]-(b:Decision {id: $to})
      RETURN count(r) AS count
    `;

    const rows = await this.kuzuService.query<{ count: number }>(query, {
      from: fromId,
      to: toId,
    });

    return rows.length > 0 && rows[0].count > 0;
  }

  /**
   * Get tags for a decision from its content (parsed from frontmatter)
   * Note: Tags are stored in the Decision content as YAML frontmatter
   */
  async getDecisionTags(decisionId: string): Promise<string[]> {
    const decision = await this.getDecision(decisionId);
    if (!decision) {
      return [];
    }

    // Parse tags from content (they're in YAML frontmatter)
    const content = decision.content;
    const tagsMatch = content.match(/^tags:\s*\[(.*?)\]/m) ||
                      content.match(/^tags:\s*\n((?:\s*-\s*.+\n?)+)/m);

    if (!tagsMatch) {
      return [];
    }

    // Parse array format: tags: [tag1, tag2]
    if (tagsMatch[0].includes('[')) {
      return tagsMatch[1]
        .split(',')
        .map(t => t.trim().replace(/['"]/g, ''))
        .filter(t => t.length > 0);
    }

    // Parse list format: tags:\n  - tag1\n  - tag2
    return tagsMatch[1]
      .split('\n')
      .map(t => t.replace(/^\s*-\s*/, '').trim().replace(/['"]/g, ''))
      .filter(t => t.length > 0);
  }
}
