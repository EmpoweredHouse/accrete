/**
 * T026: accrete_list_decisions tool implementation
 *
 * List decision records with optional filtering by type and status.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { IndexService } from '../../index/index-service.js';
import { formatDecisionTable, errorResult, type ToolResult } from './index.js';
import { mcpLogger } from '../../../utils/logger.js';

/**
 * Input schema for accrete_list_decisions tool
 */
export const AccreteListDecisionsInputSchema = z.object({
  type: z
    .enum(['adr', 'pdr', 'sdr'])
    .optional()
    .describe('Filter by decision type'),
  status: z
    .enum(['proposed', 'accepted', 'deprecated', 'superseded'])
    .optional()
    .describe('Filter by status'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe('Maximum decisions to return'),
  offset: z
    .number()
    .int()
    .min(0)
    .default(0)
    .describe('Offset for pagination'),
});

export type AccreteListDecisionsInput = z.infer<typeof AccreteListDecisionsInputSchema>;

/**
 * Structured result for list tool
 */
interface ListStructuredResult {
  decisions: Array<{
    id: string;
    title: string;
    type: string;
    status: string;
    date: string;
  }>;
  total: number;
  offset: number;
  limit: number;
}

/**
 * Execute the list tool
 */
async function executeList(
  input: AccreteListDecisionsInput,
  basePath: string,
): Promise<ToolResult> {
  mcpLogger.debug('Executing accrete_list_decisions', {
    type: input.type,
    status: input.status,
    limit: input.limit,
    offset: input.offset,
  });

  // Initialize services outside try block for proper cleanup
  const indexService = new IndexService(basePath);

  try {
    const initResult = await indexService.initialize();

    if (!initResult.success) {
      return errorResult('Decision index not initialized. Run \'accrete index init\' first.');
    }

    // Get all decisions from Kuzu
    const kuzuService = indexService.getKuzuService();
    const allDecisions = await kuzuService.getAllDecisions();

    // Apply filters
    let filtered = allDecisions;

    if (input.type) {
      const typeUpper = input.type.toUpperCase();
      filtered = filtered.filter((d) => d.type.toUpperCase() === typeUpper);
    }

    if (input.status) {
      const statusLower = input.status.toLowerCase();
      filtered = filtered.filter((d) => d.status.toLowerCase() === statusLower);
    }

    // Sort by ID
    filtered.sort((a, b) => a.id.localeCompare(b.id));

    // Get total before pagination
    const total = filtered.length;

    // Apply pagination
    const paginated = filtered.slice(input.offset, input.offset + input.limit);

    // Format results
    const formattedDecisions = paginated.map((d) => ({
      id: d.id,
      title: d.title,
      type: d.type.toLowerCase(),
      status: d.status,
      date: d.date || '',
    }));

    // Build title based on filters
    let title = 'Decisions';
    if (input.type) {
      title = `${input.type.toUpperCase()}s`;
    }
    if (input.status) {
      title += ` (${input.status})`;
    }

    // Format as markdown
    const table = formatDecisionTable(formattedDecisions);
    const paginationInfo = `\nShowing ${formattedDecisions.length} of ${total} total`;
    const text = `## ${title}\n\n${table}${paginationInfo}`;

    // Build structured content
    const structuredContent: ListStructuredResult = {
      decisions: formattedDecisions,
      total,
      offset: input.offset,
      limit: input.limit,
    };

    return {
      content: [{ type: 'text', text }],
      structuredContent: structuredContent as unknown as Record<string, unknown>,
    };
  } catch (error) {
    mcpLogger.error('List tool error', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    // Provide more specific error messages
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('kuzu') || message.includes('database')) {
      return errorResult('Graph database error. Try running \'accrete index rebuild\'.');
    }
    return errorResult(message || 'Failed to list decisions');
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
 * Create and register the list tool with the MCP server
 */
export function createListTool(basePath: string): (server: McpServer) => void {
  return (server: McpServer) => {
    server.tool(
      'accrete_list_decisions',
      'List decision records with optional filtering by type (adr/pdr/sdr) and status (proposed/accepted/deprecated/superseded). Supports pagination.',
      AccreteListDecisionsInputSchema.shape,
      async (input) => {
        return executeList(input as AccreteListDecisionsInput, basePath);
      },
    );

    mcpLogger.debug('Registered tool: accrete_list_decisions');
  };
}
