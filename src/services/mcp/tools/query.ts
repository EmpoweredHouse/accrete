/**
 * T022-T025: accrete_query tool implementation
 *
 * Semantic search of decision records using natural language.
 * Features:
 * - T022: Basic semantic search
 * - T023: Type filtering (adr/pdr/sdr)
 * - T024: Relevance scoring and snippet extraction
 * - T025: Relationship information in results
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SearchService } from '../../search/search-service.js';
import { IndexService } from '../../index/index-service.js';
import type { DecisionType } from '../../../models/decision.js';
import { formatSearchResults, errorResult, type ToolResult } from './index.js';
import { mcpLogger } from '../../../utils/logger.js';

/**
 * T022: Input schema for accrete_query tool
 */
export const AccreteQueryInputSchema = z.object({
  query: z
    .string()
    .min(1)
    .max(500)
    .describe('Natural language search query'),
  type: z
    .enum(['adr', 'pdr', 'sdr'])
    .optional()
    .describe('Filter by decision type'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(5)
    .describe('Maximum number of results to return'),
});

export type AccreteQueryInput = z.infer<typeof AccreteQueryInputSchema>;

/**
 * Structured result for query tool
 */
interface QueryStructuredResult {
  decisions: Array<{
    id: string;
    title: string;
    type: string;
    status: string;
    score: number;
    snippet: string;
    relationships?: Array<{
      type: string;
      targetId: string;
    }>;
  }>;
  totalCount: number;
  query: string;
}

/**
 * Execute the query tool
 */
async function executeQuery(
  input: AccreteQueryInput,
  basePath: string,
): Promise<ToolResult> {
  mcpLogger.debug('Executing accrete_query', { query: input.query, type: input.type, limit: input.limit });

  // Initialize services outside try block for proper cleanup
  const indexService = new IndexService(basePath);
  const searchService = new SearchService(indexService);

  try {
    // Initialize the index
    const initResult = await indexService.initialize();
    if (!initResult.success) {
      return errorResult('Decision index not initialized. Run \'accrete index init\' first.');
    }

    // T023: Prepare type filter
    const types: DecisionType[] | undefined = input.type
      ? [input.type.toUpperCase() as DecisionType]
      : undefined;

    // T024-T025: Search with relationships
    const results = await searchService.searchWithRelationships(
      input.query,
      input.limit * 2, // Get more results for filtering
      0.3, // Lower threshold for L2 distance
    );

    // Apply type filter and limit
    const filteredResults = results
      .filter((r) => !types || types.includes(r.decision.type as DecisionType))
      .slice(0, input.limit);

    // T024: Extract snippets and format results
    const formattedResults = filteredResults.map((r) => {
      const decision = r.decision;

      // Extract snippet from content (first 150 chars)
      const snippet = decision.content
        ? decision.content.slice(0, 150).trim() + (decision.content.length > 150 ? '...' : '')
        : '';

      // T025: Flatten relationship information from object with arrays to array
      const relationships: Array<{ type: string; targetId: string }> = [];
      if (r.relationships) {
        const { supersedes, references, relatedTo, enables } = r.relationships;
        for (const id of supersedes) {
          relationships.push({ type: 'supersedes', targetId: id });
        }
        for (const id of references) {
          relationships.push({ type: 'references', targetId: id });
        }
        for (const id of relatedTo) {
          relationships.push({ type: 'relates_to', targetId: id });
        }
        for (const id of enables) {
          relationships.push({ type: 'enables', targetId: id });
        }
      }

      return {
        id: decision.id,
        title: decision.title,
        type: decision.type.toLowerCase(),
        status: decision.status,
        score: r.score,
        snippet,
        relationships: relationships.length > 0 ? relationships : undefined,
      };
    });

    // Format as markdown
    const text = formatSearchResults(input.query, formattedResults);

    // Build structured content
    const structuredContent: QueryStructuredResult = {
      decisions: formattedResults,
      totalCount: formattedResults.length,
      query: input.query,
    };

    return {
      content: [{ type: 'text', text }],
      structuredContent: structuredContent as unknown as Record<string, unknown>,
    };
  } catch (error) {
    mcpLogger.error('Query tool error', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    // Provide more specific error messages
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('ENOENT') || message.includes('not found')) {
      return errorResult('Decision files not found. Ensure .decisions/ directory exists.');
    }
    if (message.includes('embedding') || message.includes('pipeline')) {
      return errorResult('Embedding model failed to load. Check network connection and try again.');
    }
    if (message.includes('kuzu') || message.includes('database')) {
      return errorResult('Graph database error. Try running \'accrete index rebuild\'.');
    }
    return errorResult(message || 'Failed to execute search query');
  } finally {
    // Always clean up resources
    try {
      await indexService.close();
    } catch {
      // Ignore cleanup errors
    }
  }
}

/**
 * Create and register the query tool with the MCP server
 */
export function createQueryTool(basePath: string): (server: McpServer) => void {
  return (server: McpServer) => {
    server.tool(
      'accrete_query',
      'Search decision records using natural language. Returns relevant ADRs, PDRs, and SDRs with relevance scores and snippets.',
      AccreteQueryInputSchema.shape,
      async (input) => {
        return executeQuery(input as AccreteQueryInput, basePath);
      },
    );

    mcpLogger.debug('Registered tool: accrete_query');
  };
}
