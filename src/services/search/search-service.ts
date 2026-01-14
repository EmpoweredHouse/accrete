/**
 * T024-T027: SearchService implementation
 *
 * Service for performing semantic searches on decision records.
 */

import type { SearchResult, SearchOptions } from '../../models/search-result.js';
import { DEFAULT_SEARCH_OPTIONS } from '../../models/search-result.js';
import type { EmbeddingService } from '../embedding/embedding-service.js';
import { LocalEmbedder } from '../embedding/local-embedder.js';
import type { IIndexService } from '../index/index-service.js';
import { IndexService } from '../index/index-service.js';
// Note: LanceDB helper functions removed - now using Kuzu for all search operations
import { KuzuQueries, type ImpactResult, type ChainResult, type SearchResultWithRelationships } from '../graph/kuzu-queries.js';
import type { RelationshipResult } from '../../models/relationship.js';

/**
 * T024: SearchService interface
 */
export interface ISearchService {
  /**
   * Search for decisions using natural language
   * @param query - Natural language search query
   * @param options - Search options
   * @returns Ranked search results
   */
  search(query: string, options?: SearchOptions): Promise<SearchResult[]>;

  /**
   * Find decisions related to given text
   * @param text - Text content to find related decisions for
   * @param options - Search options
   * @returns Related decisions with similarity scores
   */
  findRelated(text: string, options?: SearchOptions): Promise<SearchResult[]>;

  /**
   * Find decisions related to an existing decision
   * @param decisionId - ID of the decision to find related content for
   * @param options - Search options
   * @returns Related decisions (excluding self)
   */
  findRelatedToDecision(
    decisionId: string,
    options?: SearchOptions,
  ): Promise<SearchResult[]>;

  /**
   * T030: Get decisions that depend on or reference the specified decision
   * @param decisionId - ID of the decision to analyze
   * @param depth - Maximum relationship hops to traverse (default: 3)
   * @returns Impact results with relationship info
   */
  getImpactedDecisions(decisionId: string, depth?: number): Promise<ImpactResult[]>;

  /**
   * T040: Get the enabling chain (ancestors) of a decision
   * @param decisionId - ID of the decision to analyze
   * @returns Chain of decisions that enabled this one (root first)
   */
  getEnablingChain(decisionId: string): Promise<ChainResult[]>;

  /**
   * T040: Get decisions enabled by (descendants of) a decision
   * @param decisionId - ID of the decision to analyze
   * @returns Chain of decisions enabled by this one (closest first)
   */
  getDescendantChain(decisionId: string): Promise<ChainResult[]>;

  /**
   * T047: Search with relationships included in results
   * @param query - Natural language search query
   * @param options - Search options (limit, threshold)
   * @returns Search results with relationship data
   */
  searchWithRelationships(
    query: string,
    limit?: number,
    threshold?: number,
  ): Promise<SearchResultWithRelationships[]>;

  /**
   * T055: Find shortest path between two decisions
   * @param fromId - Starting decision ID
   * @param toId - Target decision ID
   * @returns Path as array of relationship edges, or null if no path
   */
  findPath(fromId: string, toId: string): Promise<RelationshipResult[] | null>;

  /**
   * T055: Find all paths between two decisions
   * @param fromId - Starting decision ID
   * @param toId - Target decision ID
   * @param maxDepth - Maximum path depth (default: 5)
   * @returns Array of paths
   */
  findAllPaths(fromId: string, toId: string, maxDepth?: number): Promise<RelationshipResult[][]>;
}

/**
 * T025-T27: SearchService implementation
 */
export class SearchService implements ISearchService {
  private readonly embeddingService: EmbeddingService;
  private readonly indexService: IIndexService;

  constructor(indexService?: IIndexService, embeddingService?: EmbeddingService) {
    this.embeddingService = embeddingService || LocalEmbedder.getInstance();
    this.indexService = indexService || new IndexService();
  }

  /**
   * T026: Search for decisions using natural language
   */
  async search(query: string, options?: SearchOptions): Promise<SearchResult[]> {
    const opts = { ...DEFAULT_SEARCH_OPTIONS, ...options };

    // Get KuzuService for semantic search
    const kuzuService = this.indexService.getKuzuService();
    if (!kuzuService.isInitialized()) {
      return []; // Index not initialized
    }

    // Generate query embedding
    const queryVector = await this.embeddingService.embed(query);

    // Use KuzuQueries for semantic search
    const queries = new KuzuQueries(kuzuService);
    const results = await queries.semanticSearch(queryVector, opts.limit * 2, opts.threshold);

    // Convert to SearchResult format with filtering
    const formattedResults: SearchResult[] = [];

    for (const result of results) {
      const decision = result.decision;

      // Apply type filter if specified
      if (opts.types && opts.types.length > 0) {
        if (!opts.types.includes(decision.type as any)) {
          continue;
        }
      }

      // Apply status filter if specified
      if (opts.statuses && opts.statuses.length > 0) {
        if (!opts.statuses.includes(decision.status)) {
          continue;
        }
      }

      // Construct path from type and id
      const typeLower = decision.type.toLowerCase();
      const idParts = decision.id.split('-');
      const idNum = idParts.length > 1 ? idParts.slice(1).join('-') : decision.id;
      const slug = decision.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50);
      const path = `.decisions/${typeLower}/${idNum}-${slug}.md`;

      // Create excerpt from content
      const excerpt = decision.content
        ? decision.content.slice(0, 150).trim() + (decision.content.length > 150 ? '...' : '')
        : '';

      formattedResults.push({
        id: decision.id,
        path,
        type: decision.type as any,
        title: decision.title,
        status: decision.status,
        score: result.score,
        excerpt,
      });
    }

    // Sort by score and limit
    return formattedResults
      .sort((a, b) => b.score - a.score)
      .slice(0, opts.limit);
  }

  /**
   * Find decisions related to given text
   */
  async findRelated(text: string, options?: SearchOptions): Promise<SearchResult[]> {
    // Same as search, text is treated as the query
    return this.search(text, options);
  }

  /**
   * Find decisions related to an existing decision
   */
  async findRelatedToDecision(
    decisionId: string,
    options?: SearchOptions,
  ): Promise<SearchResult[]> {
    // Get KuzuService for search
    const kuzuService = this.indexService.getKuzuService();
    if (!kuzuService.isInitialized()) {
      return []; // Index not initialized
    }

    // Find the decision by ID to get its vector
    const decision = await kuzuService.getDecision(decisionId);
    if (!decision || !decision.vector) {
      return [];
    }

    // Use KuzuQueries for semantic search with the decision's vector
    const opts = { ...DEFAULT_SEARCH_OPTIONS, ...options };
    const queries = new KuzuQueries(kuzuService);
    const results = await queries.semanticSearch(decision.vector, opts.limit * 2, opts.threshold);

    // Convert to SearchResult format, excluding self
    const formattedResults: SearchResult[] = [];

    for (const result of results) {
      // Exclude the original decision
      if (result.decision.id === decisionId) {
        continue;
      }

      const decisionData = result.decision;

      // Apply type filter if specified
      if (opts.types && opts.types.length > 0) {
        if (!opts.types.includes(decisionData.type as any)) {
          continue;
        }
      }

      // Apply status filter if specified
      if (opts.statuses && opts.statuses.length > 0) {
        if (!opts.statuses.includes(decisionData.status)) {
          continue;
        }
      }

      // Construct path from type and id
      const typeLower = decisionData.type.toLowerCase();
      const idParts = decisionData.id.split('-');
      const idNum = idParts.length > 1 ? idParts.slice(1).join('-') : decisionData.id;
      const slug = decisionData.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50);
      const path = `.decisions/${typeLower}/${idNum}-${slug}.md`;

      // Create excerpt from content
      const excerpt = decisionData.content
        ? decisionData.content.slice(0, 150).trim() + (decisionData.content.length > 150 ? '...' : '')
        : '';

      formattedResults.push({
        id: decisionData.id,
        path,
        type: decisionData.type as any,
        title: decisionData.title,
        status: decisionData.status,
        score: result.score,
        excerpt,
      });
    }

    // Sort by score and limit
    return formattedResults
      .sort((a, b) => b.score - a.score)
      .slice(0, opts.limit);
  }

  /**
   * T030: Get decisions that depend on or reference the specified decision
   */
  async getImpactedDecisions(decisionId: string, depth: number = 3): Promise<ImpactResult[]> {
    // Get the Kuzu service from index service
    const kuzuService = await this.indexService.getKuzuService();
    if (!kuzuService) {
      return []; // Index not initialized
    }

    // Create queries instance and execute
    const queries = new KuzuQueries(kuzuService);
    return queries.getImpactedDecisions(decisionId, depth);
  }

  /**
   * T040: Get the enabling chain (ancestors) of a decision
   */
  async getEnablingChain(decisionId: string): Promise<ChainResult[]> {
    const kuzuService = await this.indexService.getKuzuService();
    if (!kuzuService) {
      return []; // Index not initialized
    }

    const queries = new KuzuQueries(kuzuService);
    return queries.getEnablingChain(decisionId);
  }

  /**
   * T040: Get decisions enabled by (descendants of) a decision
   */
  async getDescendantChain(decisionId: string): Promise<ChainResult[]> {
    const kuzuService = await this.indexService.getKuzuService();
    if (!kuzuService) {
      return []; // Index not initialized
    }

    const queries = new KuzuQueries(kuzuService);
    return queries.getDescendantChain(decisionId);
  }

  /**
   * T047: Search with relationships included in results
   */
  async searchWithRelationships(
    query: string,
    limit: number = 5,
    threshold: number = 0.7,
  ): Promise<SearchResultWithRelationships[]> {
    const kuzuService = await this.indexService.getKuzuService();
    if (!kuzuService) {
      return []; // Index not initialized
    }

    // Generate query embedding
    const queryVector = await this.embeddingService.embed(query);

    // Use KuzuQueries for semantic search with relationships
    const queries = new KuzuQueries(kuzuService);
    return queries.semanticSearch(queryVector, limit, threshold);
  }

  /**
   * T055: Find shortest path between two decisions
   */
  async findPath(fromId: string, toId: string): Promise<RelationshipResult[] | null> {
    const kuzuService = await this.indexService.getKuzuService();
    if (!kuzuService) {
      return null; // Index not initialized
    }

    const queries = new KuzuQueries(kuzuService);
    return queries.findPath(fromId, toId);
  }

  /**
   * T055: Find all paths between two decisions
   */
  async findAllPaths(fromId: string, toId: string, maxDepth: number = 5): Promise<RelationshipResult[][]> {
    const kuzuService = await this.indexService.getKuzuService();
    if (!kuzuService) {
      return []; // Index not initialized
    }

    const queries = new KuzuQueries(kuzuService);
    return queries.findAllPaths(fromId, toId, maxDepth);
  }
}
