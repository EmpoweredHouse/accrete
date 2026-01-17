/**
 * T021: Base tool handler interface with Zod validation
 *
 * Common types and utilities for MCP tool implementations.
 * All tools use Zod for input validation as required by MCP SDK.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { z } from 'zod';

/**
 * MCP tool result content item
 */
export interface ToolContentItem {
  type: 'text';
  text: string;
}

/**
 * Standard MCP tool result format
 * Includes index signature to be compatible with MCP SDK CallToolResult
 */
export interface ToolResult {
  content: ToolContentItem[];
  isError?: boolean;
  structuredContent?: Record<string, unknown>;
  [key: string]: unknown;
}

/**
 * Base interface for tool handlers
 */
export interface ToolHandler<TInput, TOutput extends ToolResult = ToolResult> {
  /** Tool name as exposed via MCP */
  readonly name: string;

  /** Human-readable description */
  readonly description: string;

  /** Zod schema for input validation */
  readonly inputSchema: z.ZodType<TInput>;

  /** Execute the tool with validated input */
  execute(input: TInput): Promise<TOutput>;
}

/**
 * Tool registration function type
 */
export type ToolRegistrar = (server: McpServer) => void;

/**
 * Create a text content item
 */
export function textContent(text: string): ToolContentItem {
  return { type: 'text', text };
}

/**
 * Create a success result
 */
export function successResult(
  text: string,
  structuredContent?: Record<string, unknown>,
): ToolResult {
  return {
    content: [textContent(text)],
    ...(structuredContent && { structuredContent }),
  };
}

/**
 * Create an error result
 */
export function errorResult(message: string): ToolResult {
  return {
    content: [textContent(`Error: ${message}`)],
    isError: true,
  };
}

/**
 * Format a decision list as markdown table
 */
export function formatDecisionTable(
  decisions: Array<{
    id: string;
    title: string;
    type?: string;
    status?: string;
    date?: string;
  }>,
): string {
  if (decisions.length === 0) {
    return 'No decisions found.';
  }

  const lines = ['| ID | Title | Type | Status | Date |', '|-----|-------|------|--------|------|'];

  for (const d of decisions) {
    lines.push(
      `| ${d.id} | ${d.title} | ${d.type || '-'} | ${d.status || '-'} | ${d.date || '-'} |`,
    );
  }

  return lines.join('\n');
}

/**
 * Format search results as markdown
 */
export function formatSearchResults(
  query: string,
  results: Array<{
    id: string;
    title: string;
    score: number;
    status?: string;
    snippet?: string;
    relationships?: Array<{ type: string; targetId: string }>;
  }>,
): string {
  if (results.length === 0) {
    return `No decisions found matching "${query}". Try broader search terms.`;
  }

  const lines = [`## Search Results for "${query}"\n`, `Found ${results.length} decision(s):\n`];

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const scorePercent = Math.round(r.score * 100);
    lines.push(`${i + 1}. **${r.id}: ${r.title}** (relevance: ${scorePercent}%)`);
    if (r.status) {
      lines.push(`   Status: ${r.status}`);
    }
    if (r.snippet) {
      lines.push(`   > ${r.snippet}`);
    }
    if (r.relationships && r.relationships.length > 0) {
      const relStr = r.relationships.map((rel) => `${rel.type} ${rel.targetId}`).join(', ');
      lines.push(`   Relationships: ${relStr}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Re-export tool implementations for convenience
 */
export { createQueryTool } from './query.js';
export { createListTool } from './list.js';
export { createGetTool } from './get.js';
export { createContextTool } from './context.js';
export { createCreateTool } from './create.js';
