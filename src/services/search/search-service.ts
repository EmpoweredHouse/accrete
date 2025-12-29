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
import {
  formatResults,
  filterByThreshold,
  sortByScore,
  type LanceDBResult,
} from './result-formatter.js';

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

    // Get the table
    const table = await this.indexService.getTable();
    if (!table) {
      return []; // Index not initialized
    }

    // Generate query embedding
    const queryVector = await this.embeddingService.embed(query);

    // Build query
    let searchQuery = table.search(queryVector).limit(opts.limit * 2); // Fetch extra for filtering

    // Apply type filter if specified
    if (opts.types && opts.types.length > 0) {
      const typeFilter = opts.types.map((t) => `type = '${t}'`).join(' OR ');
      searchQuery = searchQuery.where(typeFilter);
    }

    // Apply status filter if specified
    if (opts.statuses && opts.statuses.length > 0) {
      const statusFilter = opts.statuses.map((s) => `status = '${s}'`).join(' OR ');
      searchQuery = searchQuery.where(statusFilter);
    }

    // Execute search
    const results = (await searchQuery.toArray()) as LanceDBResult[];

    // Format and filter results
    let formattedResults = formatResults(results);

    // Apply threshold filter
    // T027: Convert threshold to distance (LanceDB uses distance, not similarity)
    // threshold 0.7 means distance <= 0.3
    formattedResults = filterByThreshold(formattedResults, opts.threshold);

    // Sort by score and limit
    formattedResults = sortByScore(formattedResults).slice(0, opts.limit);

    return formattedResults;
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
    const table = await this.indexService.getTable();
    if (!table) {
      return [];
    }

    // Find the decision by ID
    const results = (await table.search([]).where(`id = '${decisionId}'`).limit(1).toArray()) as Array<{
      vector: number[];
      content: string;
      title: string;
    }>;

    if (results.length === 0) {
      return [];
    }

    const decision = results[0];

    // Use the existing vector for similarity search
    const opts = { ...DEFAULT_SEARCH_OPTIONS, ...options };

    const searchResults = (await table
      .search(decision.vector)
      .where(`id != '${decisionId}'`) // Exclude self
      .limit(opts.limit * 2)
      .toArray()) as LanceDBResult[];

    // Format and filter
    let formattedResults = formatResults(searchResults);
    formattedResults = filterByThreshold(formattedResults, opts.threshold);
    formattedResults = sortByScore(formattedResults).slice(0, opts.limit);

    return formattedResults;
  }
}
