/**
 * T028: ResultFormatter for transforming LanceDB results to SearchResult
 *
 * Handles ranking and formatting of search results.
 */

import type { SearchResult } from '../../models/search-result.js';
import type { DecisionType } from '../../models/decision.js';

/**
 * Raw result from LanceDB query
 */
export interface LanceDBResult {
  id: string;
  path: string;
  type: string;
  title: string;
  status: string;
  content: string;
  _distance?: number;
}

/**
 * Format LanceDB results to SearchResult array
 *
 * @param results - Raw LanceDB query results
 * @param excerptLength - Maximum length of excerpt
 * @returns Formatted search results
 */
export function formatResults(
  results: LanceDBResult[],
  excerptLength: number = 200,
): SearchResult[] {
  return results.map((result) => ({
    id: result.id,
    path: result.path,
    type: result.type as DecisionType,
    title: result.title,
    status: result.status,
    // Convert L2 distance to similarity score
    // For normalized vectors (like MiniLM), L2 distance is in [0, 2] range
    // where 0 = identical, √2 ≈ 1.41 = orthogonal, 2 = opposite
    // Formula: score = 1 - (distance / 2) maps to [1, 0] range
    score: result._distance !== undefined ? Math.max(0, 1 - result._distance / 2) : 1,
    excerpt: createExcerpt(result.content, excerptLength),
  }));
}

/**
 * Create an excerpt from content
 *
 * @param content - Full content text
 * @param maxLength - Maximum excerpt length
 * @returns Truncated excerpt
 */
export function createExcerpt(content: string, maxLength: number = 200): string {
  // Remove markdown formatting for cleaner excerpt
  let clean = content
    .replace(/^#+\s+.*/gm, '') // Remove headers
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Replace links with text
    .replace(/[*_`]/g, '') // Remove emphasis markers
    .replace(/\n+/g, ' ') // Replace newlines with spaces
    .trim();

  if (clean.length <= maxLength) {
    return clean;
  }

  // Truncate at word boundary
  const truncated = clean.substring(0, maxLength);
  const lastSpace = truncated.lastIndexOf(' ');

  return (lastSpace > 0 ? truncated.substring(0, lastSpace) : truncated) + '...';
}

/**
 * Filter results by similarity threshold
 *
 * @param results - Search results
 * @param threshold - Minimum similarity score (0-1)
 * @returns Filtered results
 */
export function filterByThreshold(
  results: SearchResult[],
  threshold: number,
): SearchResult[] {
  return results.filter((result) => result.score >= threshold);
}

/**
 * Sort results by score (descending)
 *
 * @param results - Search results
 * @returns Sorted results
 */
export function sortByScore(results: SearchResult[]): SearchResult[] {
  return [...results].sort((a, b) => b.score - a.score);
}
