/**
 * T027: accrete_get_decision tool implementation
 *
 * Retrieve the full content of a specific decision record.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { IndexService } from '../../index/index-service.js';
import { errorResult, type ToolResult } from './index.js';
import { mcpLogger } from '../../../utils/logger.js';

/**
 * Input schema for accrete_get_decision tool
 */
export const AccreteGetDecisionInputSchema = z.object({
  decisionId: z
    .string()
    .regex(/^(ADR|PDR|SDR)-\d{3}$/i)
    .describe('Decision identifier (e.g., ADR-001, PDR-002)'),
});

export type AccreteGetDecisionInput = z.infer<typeof AccreteGetDecisionInputSchema>;

/**
 * Structured result for get tool
 */
interface GetStructuredResult {
  id: string;
  title: string;
  type: string;
  status: string;
  date: string;
  content: string;
  relationships: Array<{
    type: string;
    targetId: string;
  }>;
}

/**
 * Execute the get tool
 */
async function executeGet(
  input: AccreteGetDecisionInput,
  basePath: string,
): Promise<ToolResult> {
  // Normalize decision ID to uppercase
  const decisionId = input.decisionId.toUpperCase();
  mcpLogger.debug('Executing accrete_get_decision', { decisionId });

  // Initialize services outside try block for proper cleanup
  const indexService = new IndexService(basePath);

  try {
    const initResult = await indexService.initialize();

    if (!initResult.success) {
      return errorResult('Decision index not initialized. Run \'accrete index init\' first.');
    }

    // Get decision from Kuzu
    const kuzuService = indexService.getKuzuService();
    const decision = await kuzuService.getDecision(decisionId);

    if (!decision) {
      return errorResult(`Decision ${decisionId} not found`);
    }

    // Get relationships for this decision
    const relationships: Array<{ type: string; targetId: string }> = [];

    try {
      // Get outgoing relationships
      const outgoing = await kuzuService.query<{
        type: string;
        to_id: string;
      }>(`
        MATCH (from:Decision {id: $id})-[r]->(to:Decision)
        RETURN type(r) AS type, to.id AS to_id
      `, { id: decisionId });

      for (const rel of outgoing) {
        relationships.push({
          type: rel.type.toLowerCase(),
          targetId: rel.to_id,
        });
      }
    } catch {
      // Relationships query failed, continue without them
      mcpLogger.debug('Failed to get relationships for decision', { decisionId });
    }

    // Format as markdown
    const lines: string[] = [
      `# ${decision.id}: ${decision.title}`,
      '',
      `**Type**: ${decision.type}`,
      `**Status**: ${decision.status}`,
      `**Date**: ${decision.date || 'Unknown'}`,
      '',
    ];

    if (relationships.length > 0) {
      lines.push('## Relationships', '');
      for (const rel of relationships) {
        lines.push(`- ${rel.type}: ${rel.targetId}`);
      }
      lines.push('');
    }

    lines.push('## Content', '', decision.content || '(No content)');

    const text = lines.join('\n');

    // Build structured content
    const structuredContent: GetStructuredResult = {
      id: decision.id,
      title: decision.title,
      type: decision.type.toLowerCase(),
      status: decision.status,
      date: decision.date || '',
      content: decision.content || '',
      relationships,
    };

    return {
      content: [{ type: 'text', text }],
      structuredContent: structuredContent as unknown as Record<string, unknown>,
    };
  } catch (error) {
    mcpLogger.error('Get tool error', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    // Provide more specific error messages
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('kuzu') || message.includes('database')) {
      return errorResult('Graph database error. Try running \'accrete index rebuild\'.');
    }
    return errorResult(message || 'Failed to get decision');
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
 * Create and register the get tool with the MCP server
 */
export function createGetTool(basePath: string): (server: McpServer) => void {
  return (server: McpServer) => {
    server.tool(
      'accrete_get_decision',
      'Retrieve the full content of a specific decision record by its ID (e.g., ADR-001, PDR-002).',
      AccreteGetDecisionInputSchema.shape,
      async (input) => {
        return executeGet(input as AccreteGetDecisionInput, basePath);
      },
    );

    mcpLogger.debug('Registered tool: accrete_get_decision');
  };
}
