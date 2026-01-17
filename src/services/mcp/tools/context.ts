/**
 * T029-T034: accrete_context tool implementation
 *
 * Generate contextual summaries of decisions relevant to a topic.
 * Features:
 * - T029: Basic context generation
 * - T030: Decision grouping by type (ADR, PDR, SDR)
 * - T031: Key point extraction from decisions
 * - T032: Scope filtering (architecture/product/strategy/all)
 * - T033: Active vs deprecated decision distinction
 * - T034: Respect max_decisions_in_context config limit
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SearchService } from '../../search/search-service.js';
import { IndexService } from '../../index/index-service.js';
import type { DecisionType } from '../../../models/decision.js';
import { errorResult, type ToolResult } from './index.js';
import { mcpLogger } from '../../../utils/logger.js';
import { DEFAULT_MCP_CONFIG } from '../../../models/mcp-config.js';

/**
 * T032: Scope to decision type mapping
 */
const SCOPE_TO_TYPES: Record<string, DecisionType[]> = {
  all: ['adr', 'pdr', 'sdr'],
  architecture: ['adr'],
  product: ['pdr'],
  strategy: ['sdr'],
};

/**
 * T029: Input schema for accrete_context tool
 */
export const AccreteContextInputSchema = z.object({
  topic: z
    .string()
    .min(1)
    .max(200)
    .describe('Topic to get context for'),
  scope: z
    .enum(['all', 'architecture', 'product', 'strategy'])
    .optional()
    .default('all')
    .describe('Limit to specific decision types'),
});

export type AccreteContextInput = z.infer<typeof AccreteContextInputSchema>;

/**
 * T031: Extract key points from decision content
 * Extracts bullet points, numbered items, or first sentences from each section
 */
function extractKeyPoints(content: string, maxPoints: number = 3): string[] {
  const keyPoints: string[] = [];

  // Look for bullet points or numbered lists
  const bulletMatches = content.match(/^[\s]*[-*•]\s*(.+)$/gm);
  if (bulletMatches) {
    for (const match of bulletMatches.slice(0, maxPoints)) {
      const text = match.replace(/^[\s]*[-*•]\s*/, '').trim();
      if (text.length > 0 && text.length <= 200) {
        keyPoints.push(text);
      }
    }
  }

  // Look for numbered items
  const numberedMatches = content.match(/^\d+\.\s*(.+)$/gm);
  if (numberedMatches && keyPoints.length < maxPoints) {
    for (const match of numberedMatches.slice(0, maxPoints - keyPoints.length)) {
      const text = match.replace(/^\d+\.\s*/, '').trim();
      if (text.length > 0 && text.length <= 200) {
        keyPoints.push(text);
      }
    }
  }

  // If no points found, extract first sentence from the content
  if (keyPoints.length === 0) {
    const sentences = content
      .replace(/#+\s+.+/g, '') // Remove headings
      .replace(/---+/g, '') // Remove horizontal rules
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 20 && s.length < 200);

    for (const sentence of sentences.slice(0, maxPoints)) {
      keyPoints.push(sentence);
    }
  }

  return keyPoints;
}

/**
 * Decision summary for context output
 */
interface DecisionSummary {
  id: string;
  title: string;
  type: string;
  status: string;
  date: string;
  keyPoints: string[];
  supersededBy?: string;
}

/**
 * Execute the context tool
 */
async function executeContext(
  input: AccreteContextInput,
  basePath: string,
): Promise<ToolResult> {
  mcpLogger.debug('Executing accrete_context', { topic: input.topic, scope: input.scope });

  // Initialize services outside try block for proper cleanup
  const indexService = new IndexService(basePath);
  const searchService = new SearchService(indexService);

  try {
    // Initialize the index
    const initResult = await indexService.initialize();
    if (!initResult.success) {
      return errorResult('Decision index not initialized. Run \'accrete index init\' first.');
    }

    // T032: Get allowed types based on scope
    const allowedTypes = SCOPE_TO_TYPES[input.scope || 'all'];

    // Search for relevant decisions
    const results = await searchService.searchWithRelationships(
      input.topic,
      DEFAULT_MCP_CONFIG.max_decisions_in_context * 2, // Get more for filtering
      0.3, // Lower threshold for broader context
    );

    // Filter by type and convert to summaries
    const filteredResults = results.filter((r) =>
      allowedTypes.includes(r.decision.type as DecisionType)
    );

    // T034: Apply max_decisions_in_context limit
    const limitedResults = filteredResults.slice(0, DEFAULT_MCP_CONFIG.max_decisions_in_context);

    // T030 & T033: Group by type and active/deprecated status
    const activeDecisions: Map<string, DecisionSummary[]> = new Map();
    const deprecatedDecisions: Map<string, DecisionSummary[]> = new Map();

    for (const r of limitedResults) {
      const decision = r.decision;
      const isDeprecated = decision.status === 'deprecated' || decision.status === 'superseded';

      // Get supersededBy from relationships
      const supersededBy = r.relationships.supersededBy.length > 0
        ? r.relationships.supersededBy[0]
        : undefined;

      const summary: DecisionSummary = {
        id: decision.id,
        title: decision.title,
        type: decision.type,
        status: decision.status,
        date: decision.date || 'Unknown',
        keyPoints: extractKeyPoints(decision.content || '', 3),
        supersededBy,
      };

      const targetMap = isDeprecated ? deprecatedDecisions : activeDecisions;
      const typeKey = decision.type.toUpperCase();

      if (!targetMap.has(typeKey)) {
        targetMap.set(typeKey, []);
      }
      targetMap.get(typeKey)!.push(summary);
    }

    // Generate markdown output
    const scopeLabel = input.scope === 'all' ? '' : ` (${capitalize(input.scope || 'all')})`;
    const lines: string[] = [
      `## Decision Context: ${input.topic}${scopeLabel}`,
      '',
    ];

    // T033: Output active decisions first
    if (activeDecisions.size > 0) {
      lines.push('### Active Decisions', '');

      for (const [, decisions] of activeDecisions) {
        for (const d of decisions) {
          lines.push(`**${d.id}: ${d.title}**`);
          lines.push(`- Status: ${capitalize(d.status)} (${d.date})`);

          if (d.keyPoints.length > 0) {
            lines.push('- Key Points:');
            for (const point of d.keyPoints) {
              lines.push(`  - ${point}`);
            }
          }
          lines.push('');
        }
      }
    }

    // T033: Output deprecated/superseded decisions separately
    if (deprecatedDecisions.size > 0) {
      lines.push('### Deprecated/Superseded Decisions', '');

      for (const [, decisions] of deprecatedDecisions) {
        for (const d of decisions) {
          const supersededNote = d.supersededBy ? ` (Superseded by ${d.supersededBy})` : '';
          lines.push(`**${d.id}: ${d.title}**${supersededNote}`);
          lines.push(`- Status: ${capitalize(d.status)} (${d.date})`);

          if (d.keyPoints.length > 0) {
            lines.push('- Migration notes:');
            for (const point of d.keyPoints) {
              lines.push(`  - ${point}`);
            }
          }
          lines.push('');
        }
      }
    }

    // Handle no results
    if (activeDecisions.size === 0 && deprecatedDecisions.size === 0) {
      lines.push(`No decisions found related to "${input.topic}".`);
      lines.push('', 'Try a different topic or broader search terms.');
    }

    const text = lines.join('\n');

    return {
      content: [{ type: 'text', text }],
    };
  } catch (error) {
    mcpLogger.error('Context tool error', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    // Provide more specific error messages
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('embedding') || message.includes('pipeline')) {
      return errorResult('Embedding model failed to load. Check network connection and try again.');
    }
    if (message.includes('kuzu') || message.includes('database')) {
      return errorResult('Graph database error. Try running \'accrete index rebuild\'.');
    }
    return errorResult(message || 'Failed to generate context');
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
 * Capitalize first letter of a string
 */
function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

/**
 * Create and register the context tool with the MCP server
 */
export function createContextTool(basePath: string): (server: McpServer) => void {
  return (server: McpServer) => {
    server.tool(
      'accrete_context',
      'Generate a contextual summary of decisions relevant to a topic, grouped by type and status.',
      AccreteContextInputSchema.shape,
      async (input) => {
        return executeContext(input as AccreteContextInput, basePath);
      },
    );

    mcpLogger.debug('Registered tool: accrete_context');
  };
}
