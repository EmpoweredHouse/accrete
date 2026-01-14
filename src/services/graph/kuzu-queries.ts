/**
 * KuzuQueries - Cypher query builders for graph operations
 *
 * Provides reusable Cypher queries for decision graph traversal,
 * semantic search, and relationship analysis.
 */

import type { IKuzuService } from './kuzu-service.js';
import type { DecisionNode } from '../../models/decision-node.js';
import type { RelationshipType, RelationshipResult } from '../../models/relationship.js';

/**
 * Impact analysis result
 */
export interface ImpactResult {
  decision: DecisionNode;
  relationship: RelationshipType;
  depth: number;
  path?: string[];
}

/**
 * Chain result (enabling decisions)
 */
export interface ChainResult {
  decision: DecisionNode;
  depth: number;
}

/**
 * Search result with relationships
 */
export interface SearchResultWithRelationships {
  decision: DecisionNode;
  score: number;
  relationships: {
    supersedes: string[];
    supersededBy: string[];
    references: string[];
    referencedBy: string[];
    relatedTo: string[];
    enables: string[];
    enabledBy: string[];
  };
}

/**
 * Interface for Kuzu query operations
 */
export interface IKuzuQueries {
  /** Get decisions that depend on/reference a given decision */
  getImpactedDecisions(id: string, depth?: number): Promise<ImpactResult[]>;

  /** Get the enabling chain (ancestors) of a decision */
  getEnablingChain(id: string): Promise<ChainResult[]>;

  /** Get decisions enabled by (descendants of) a decision */
  getDescendantChain(id: string): Promise<ChainResult[]>;

  /** Find shortest path between two decisions */
  findPath(fromId: string, toId: string): Promise<RelationshipResult[] | null>;

  /** Find all paths between two decisions (up to a max depth) */
  findAllPaths(fromId: string, toId: string, maxDepth?: number): Promise<RelationshipResult[][]>;

  /** Semantic search with optional relationship expansion */
  semanticSearch(
    queryVector: number[],
    limit?: number,
    threshold?: number
  ): Promise<SearchResultWithRelationships[]>;

  /** Get relationships for a specific decision */
  getRelationships(id: string): Promise<SearchResultWithRelationships['relationships']>;
}

/**
 * KuzuQueries implementation
 */
export class KuzuQueries implements IKuzuQueries {
  constructor(private readonly kuzuService: IKuzuService) {}

  /**
   * Get decisions that depend on/reference a given decision
   * Used for impact analysis
   */
  async getImpactedDecisions(id: string, _depth: number = 3): Promise<ImpactResult[]> {
    // Query for decisions that reference, relate to, or are enabled by this decision
    const results: ImpactResult[] = [];

    // Direct references (incoming REFERENCES edges)
    const referencingQuery = `
      MATCH (d:Decision {id: $id})<-[r:REFERENCES]-(dep:Decision)
      RETURN dep.id AS id, dep.type AS type, dep.title AS title, dep.status AS status,
             dep.date AS date, dep.content AS content, dep.contentHash AS contentHash,
             dep.vector AS vector, dep.indexedAt AS indexedAt,
             'REFERENCES' AS relationship, 1 AS depth
    `;

    const referencingRows = await this.kuzuService.query<{
      id: string;
      type: string;
      title: string;
      status: string;
      date: string;
      content: string;
      contentHash: string;
      vector: number[] | null;
      indexedAt: string;
      relationship: string;
      depth: number;
    }>(referencingQuery, { id });

    for (const row of referencingRows) {
      results.push({
        decision: {
          id: row.id,
          type: row.type,
          title: row.title,
          status: row.status,
          date: row.date,
          content: row.content,
          contentHash: row.contentHash,
          vector: row.vector,
          indexedAt: row.indexedAt,
        } as DecisionNode,
        relationship: row.relationship as RelationshipType,
        depth: row.depth,
      });
    }

    // Related decisions (RELATES_TO edges)
    const relatedQuery = `
      MATCH (d:Decision {id: $id})-[r:RELATES_TO]-(dep:Decision)
      WHERE dep.id <> $id
      RETURN DISTINCT dep.id AS id, dep.type AS type, dep.title AS title, dep.status AS status,
             dep.date AS date, dep.content AS content, dep.contentHash AS contentHash,
             dep.vector AS vector, dep.indexedAt AS indexedAt,
             'RELATES_TO' AS relationship, 1 AS depth
    `;

    const relatedRows = await this.kuzuService.query<{
      id: string;
      type: string;
      title: string;
      status: string;
      date: string;
      content: string;
      contentHash: string;
      vector: number[] | null;
      indexedAt: string;
      relationship: string;
      depth: number;
    }>(relatedQuery, { id });

    for (const row of relatedRows) {
      // Avoid duplicates
      if (!results.some(r => r.decision.id === row.id)) {
        results.push({
          decision: {
            id: row.id,
            type: row.type,
            title: row.title,
            status: row.status,
            date: row.date,
            content: row.content,
            contentHash: row.contentHash,
            vector: row.vector,
            indexedAt: row.indexedAt,
          } as DecisionNode,
          relationship: row.relationship as RelationshipType,
          depth: row.depth,
        });
      }
    }

    // Enabled decisions (outgoing ENABLES edges)
    const enablesQuery = `
      MATCH (d:Decision {id: $id})-[r:ENABLES]->(dep:Decision)
      RETURN dep.id AS id, dep.type AS type, dep.title AS title, dep.status AS status,
             dep.date AS date, dep.content AS content, dep.contentHash AS contentHash,
             dep.vector AS vector, dep.indexedAt AS indexedAt,
             'ENABLES' AS relationship, 1 AS depth
    `;

    const enablesRows = await this.kuzuService.query<{
      id: string;
      type: string;
      title: string;
      status: string;
      date: string;
      content: string;
      contentHash: string;
      vector: number[] | null;
      indexedAt: string;
      relationship: string;
      depth: number;
    }>(enablesQuery, { id });

    for (const row of enablesRows) {
      if (!results.some(r => r.decision.id === row.id)) {
        results.push({
          decision: {
            id: row.id,
            type: row.type,
            title: row.title,
            status: row.status,
            date: row.date,
            content: row.content,
            contentHash: row.contentHash,
            vector: row.vector,
            indexedAt: row.indexedAt,
          } as DecisionNode,
          relationship: row.relationship as RelationshipType,
          depth: row.depth,
        });
      }
    }

    // Superseding decisions (incoming SUPERSEDES edges)
    const supersededByQuery = `
      MATCH (d:Decision {id: $id})<-[r:SUPERSEDES]-(dep:Decision)
      RETURN dep.id AS id, dep.type AS type, dep.title AS title, dep.status AS status,
             dep.date AS date, dep.content AS content, dep.contentHash AS contentHash,
             dep.vector AS vector, dep.indexedAt AS indexedAt,
             'SUPERSEDES' AS relationship, 1 AS depth
    `;

    const supersededByRows = await this.kuzuService.query<{
      id: string;
      type: string;
      title: string;
      status: string;
      date: string;
      content: string;
      contentHash: string;
      vector: number[] | null;
      indexedAt: string;
      relationship: string;
      depth: number;
    }>(supersededByQuery, { id });

    for (const row of supersededByRows) {
      if (!results.some(r => r.decision.id === row.id)) {
        results.push({
          decision: {
            id: row.id,
            type: row.type,
            title: row.title,
            status: row.status,
            date: row.date,
            content: row.content,
            contentHash: row.contentHash,
            vector: row.vector,
            indexedAt: row.indexedAt,
          } as DecisionNode,
          relationship: row.relationship as RelationshipType,
          depth: row.depth,
        });
      }
    }

    return results;
  }

  /**
   * Get the enabling chain (ancestors) of a decision
   * Traverses ENABLES relationships backwards
   */
  async getEnablingChain(id: string): Promise<ChainResult[]> {
    const results: ChainResult[] = [];
    const visited = new Set<string>();
    let currentIds = [id];
    let depth = 0;

    // BFS traversal to find all ancestors
    while (currentIds.length > 0 && depth < 10) {
      const nextIds: string[] = [];

      for (const currentId of currentIds) {
        if (visited.has(currentId)) continue;
        visited.add(currentId);

        // Find parents (decisions that ENABLE this one)
        const query = `
          MATCH (parent:Decision)-[:ENABLES]->(d:Decision {id: $id})
          RETURN parent.id AS id, parent.type AS type, parent.title AS title, parent.status AS status,
                 parent.date AS date, parent.content AS content, parent.contentHash AS contentHash,
                 parent.vector AS vector, parent.indexedAt AS indexedAt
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
        }>(query, { id: currentId });

        for (const row of rows) {
          if (!visited.has(row.id)) {
            results.push({
              decision: {
                id: row.id,
                type: row.type,
                title: row.title,
                status: row.status,
                date: row.date,
                content: row.content,
                contentHash: row.contentHash,
                vector: row.vector,
                indexedAt: row.indexedAt,
              } as DecisionNode,
              depth: depth + 1,
            });
            nextIds.push(row.id);
          }
        }
      }

      currentIds = nextIds;
      depth++;
    }

    // Sort by depth (root first)
    return results.sort((a, b) => b.depth - a.depth);
  }

  /**
   * Get decisions enabled by (descendants of) a decision
   */
  async getDescendantChain(id: string): Promise<ChainResult[]> {
    const results: ChainResult[] = [];
    const visited = new Set<string>();
    let currentIds = [id];
    let depth = 0;

    // BFS traversal to find all descendants
    while (currentIds.length > 0 && depth < 10) {
      const nextIds: string[] = [];

      for (const currentId of currentIds) {
        if (visited.has(currentId)) continue;
        visited.add(currentId);

        // Find children (decisions enabled by this one)
        const query = `
          MATCH (d:Decision {id: $id})-[:ENABLES]->(child:Decision)
          RETURN child.id AS id, child.type AS type, child.title AS title, child.status AS status,
                 child.date AS date, child.content AS content, child.contentHash AS contentHash,
                 child.vector AS vector, child.indexedAt AS indexedAt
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
        }>(query, { id: currentId });

        for (const row of rows) {
          if (!visited.has(row.id)) {
            results.push({
              decision: {
                id: row.id,
                type: row.type,
                title: row.title,
                status: row.status,
                date: row.date,
                content: row.content,
                contentHash: row.contentHash,
                vector: row.vector,
                indexedAt: row.indexedAt,
              } as DecisionNode,
              depth: depth + 1,
            });
            nextIds.push(row.id);
          }
        }
      }

      currentIds = nextIds;
      depth++;
    }

    // Sort by depth (closest first)
    return results.sort((a, b) => a.depth - b.depth);
  }

  /**
   * Find shortest path between two decisions
   * Returns null if no path exists
   */
  async findPath(fromId: string, toId: string): Promise<RelationshipResult[] | null> {
    // Use BFS to find shortest path
    const visited = new Map<string, { parent: string; relType: RelationshipType }>();
    let currentIds = [fromId];
    visited.set(fromId, { parent: '', relType: 'REFERENCES' });

    while (currentIds.length > 0) {
      const nextIds: string[] = [];

      for (const currentId of currentIds) {
        // Check if we've reached the target
        if (currentId === toId) {
          // Reconstruct path
          const path: RelationshipResult[] = [];
          let current = toId;
          while (current !== fromId) {
            const info = visited.get(current);
            if (!info) break;
            path.unshift({
              type: info.relType,
              from: info.parent,
              to: current,
            });
            current = info.parent;
          }
          return path;
        }

        // Find all neighbors across all relationship types
        // Kuzu doesn't support type(r), so we query each relationship type separately
        const relTypes: RelationshipType[] = ['SUPERSEDES', 'REFERENCES', 'RELATES_TO', 'ENABLES'];
        const rows: { neighborId: string; relType: string }[] = [];

        for (const relType of relTypes) {
          // Outgoing relationships
          const outQuery = `
            MATCH (d:Decision {id: $id})-[:${relType}]->(neighbor:Decision)
            RETURN neighbor.id AS neighborId
          `;
          const outRows = await this.kuzuService.query<{ neighborId: string }>(outQuery, { id: currentId });
          for (const row of outRows) {
            rows.push({ neighborId: row.neighborId, relType });
          }

          // Incoming relationships
          const inQuery = `
            MATCH (d:Decision {id: $id})<-[:${relType}]-(neighbor:Decision)
            RETURN neighbor.id AS neighborId
          `;
          const inRows = await this.kuzuService.query<{ neighborId: string }>(inQuery, { id: currentId });
          for (const row of inRows) {
            rows.push({ neighborId: row.neighborId, relType });
          }
        }

        for (const row of rows) {
          if (!visited.has(row.neighborId)) {
            visited.set(row.neighborId, {
              parent: currentId,
              relType: row.relType as RelationshipType,
            });
            nextIds.push(row.neighborId);
          }
        }
      }

      currentIds = nextIds;
    }

    // No path found
    return null;
  }

  /**
   * Find all paths between two decisions (up to max depth)
   * T054: Implementation for --all flag
   */
  async findAllPaths(fromId: string, toId: string, maxDepth: number = 5): Promise<RelationshipResult[][]> {
    const allPaths: RelationshipResult[][] = [];

    // DFS to find all paths
    const dfs = async (
      currentId: string,
      targetId: string,
      currentPath: RelationshipResult[],
      visited: Set<string>,
      depth: number,
    ): Promise<void> => {
      if (depth > maxDepth) return;

      if (currentId === targetId && currentPath.length > 0) {
        allPaths.push([...currentPath]);
        return;
      }

      // Find all neighbors across all relationship types
      // Kuzu doesn't support type(r), so we query each relationship type separately
      const relTypes: RelationshipType[] = ['SUPERSEDES', 'REFERENCES', 'RELATES_TO', 'ENABLES'];
      const rows: { neighborId: string; relType: string }[] = [];

      for (const relType of relTypes) {
        // Outgoing relationships
        const outQuery = `
          MATCH (d:Decision {id: $id})-[:${relType}]->(neighbor:Decision)
          RETURN neighbor.id AS neighborId
        `;
        const outRows = await this.kuzuService.query<{ neighborId: string }>(outQuery, { id: currentId });
        for (const row of outRows) {
          rows.push({ neighborId: row.neighborId, relType });
        }

        // Incoming relationships
        const inQuery = `
          MATCH (d:Decision {id: $id})<-[:${relType}]-(neighbor:Decision)
          RETURN neighbor.id AS neighborId
        `;
        const inRows = await this.kuzuService.query<{ neighborId: string }>(inQuery, { id: currentId });
        for (const row of inRows) {
          rows.push({ neighborId: row.neighborId, relType });
        }
      }

      for (const row of rows) {
        if (!visited.has(row.neighborId)) {
          visited.add(row.neighborId);
          currentPath.push({
            type: row.relType as RelationshipType,
            from: currentId,
            to: row.neighborId,
          });

          await dfs(row.neighborId, targetId, currentPath, visited, depth + 1);

          currentPath.pop();
          visited.delete(row.neighborId);
        }
      }
    };

    const visited = new Set<string>([fromId]);
    await dfs(fromId, toId, [], visited, 0);

    // Sort by path length (shortest first)
    allPaths.sort((a, b) => a.length - b.length);

    return allPaths;
  }

  /**
   * Semantic search using vector similarity
   * Note: This uses a simple cosine similarity calculation
   * For large datasets, consider using Kuzu's native vector index when available
   */
  async semanticSearch(
    queryVector: number[],
    limit: number = 5,
    threshold: number = 0.7
  ): Promise<SearchResultWithRelationships[]> {
    // Get all decisions with vectors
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

    // Calculate similarity scores
    const scoredResults: Array<{ decision: DecisionNode; score: number }> = [];

    for (const row of rows) {
      if (!row.vector) continue;

      const score = this.cosineSimilarity(queryVector, row.vector);
      if (score >= threshold) {
        scoredResults.push({
          decision: {
            id: row.id,
            type: row.type,
            title: row.title,
            status: row.status,
            date: row.date,
            content: row.content,
            contentHash: row.contentHash,
            vector: row.vector,
            indexedAt: row.indexedAt,
          } as DecisionNode,
          score,
        });
      }
    }

    // Sort by score and limit
    scoredResults.sort((a, b) => b.score - a.score);
    const topResults = scoredResults.slice(0, limit);

    // Fetch relationships for each result
    const resultsWithRelationships: SearchResultWithRelationships[] = [];
    for (const result of topResults) {
      const relationships = await this.getRelationships(result.decision.id);
      resultsWithRelationships.push({
        decision: result.decision,
        score: result.score,
        relationships,
      });
    }

    return resultsWithRelationships;
  }

  /**
   * Get relationships for a specific decision
   */
  async getRelationships(id: string): Promise<SearchResultWithRelationships['relationships']> {
    const relationships: SearchResultWithRelationships['relationships'] = {
      supersedes: [],
      supersededBy: [],
      references: [],
      referencedBy: [],
      relatedTo: [],
      enables: [],
      enabledBy: [],
    };

    // Outgoing SUPERSEDES
    const supersedes = await this.kuzuService.query<{ id: string }>(
      'MATCH (d:Decision {id: $id})-[:SUPERSEDES]->(other:Decision) RETURN other.id AS id',
      { id }
    );
    relationships.supersedes = supersedes.map(r => r.id);

    // Incoming SUPERSEDES (superseded by)
    const supersededBy = await this.kuzuService.query<{ id: string }>(
      'MATCH (d:Decision {id: $id})<-[:SUPERSEDES]-(other:Decision) RETURN other.id AS id',
      { id }
    );
    relationships.supersededBy = supersededBy.map(r => r.id);

    // Outgoing REFERENCES
    const references = await this.kuzuService.query<{ id: string }>(
      'MATCH (d:Decision {id: $id})-[:REFERENCES]->(other:Decision) RETURN other.id AS id',
      { id }
    );
    relationships.references = references.map(r => r.id);

    // Incoming REFERENCES
    const referencedBy = await this.kuzuService.query<{ id: string }>(
      'MATCH (d:Decision {id: $id})<-[:REFERENCES]-(other:Decision) RETURN other.id AS id',
      { id }
    );
    relationships.referencedBy = referencedBy.map(r => r.id);

    // RELATES_TO (bidirectional)
    const relatedTo = await this.kuzuService.query<{ id: string }>(
      'MATCH (d:Decision {id: $id})-[:RELATES_TO]-(other:Decision) RETURN DISTINCT other.id AS id',
      { id }
    );
    relationships.relatedTo = relatedTo.map(r => r.id);

    // Outgoing ENABLES
    const enables = await this.kuzuService.query<{ id: string }>(
      'MATCH (d:Decision {id: $id})-[:ENABLES]->(other:Decision) RETURN other.id AS id',
      { id }
    );
    relationships.enables = enables.map(r => r.id);

    // Incoming ENABLES (enabled by)
    const enabledBy = await this.kuzuService.query<{ id: string }>(
      'MATCH (d:Decision {id: $id})<-[:ENABLES]-(other:Decision) RETURN other.id AS id',
      { id }
    );
    relationships.enabledBy = enabledBy.map(r => r.id);

    return relationships;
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
}
