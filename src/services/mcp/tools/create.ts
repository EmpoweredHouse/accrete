/**
 * T036-T042: accrete_create_decision tool implementation
 *
 * Create new decision records from conversation context.
 * Features:
 * - T036: Basic tool implementation
 * - T037: Zod input validation
 * - T038: Auto-numbering using existing service
 * - T039: Template-based file generation
 * - T040: YAML frontmatter population
 * - T041: Structured output with file path and decision ID
 * - T042: File watcher update trigger
 */

import { z } from 'zod';
import path from 'node:path';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getNextNumber } from '../../numbering.js';
import { loadTemplate, generateFrontmatter } from '../../template.js';
import { generateFilename } from '../../../utils/slugify.js';
import { getDecisionTypePath } from '../../../models/config.js';
import type { DecisionType } from '../../../models/decision.js';
import * as fs from '../../filesystem.js';
import { errorResult, type ToolResult } from './index.js';
import { mcpLogger } from '../../../utils/logger.js';

/**
 * T037: Input schema for accrete_create_decision tool
 */
export const AccreteCreateDecisionInputSchema = z.object({
  type: z
    .enum(['adr', 'pdr', 'sdr'])
    .describe('Type of decision record to create'),
  title: z
    .string()
    .min(3)
    .max(100)
    .describe('Title for the decision'),
  context: z
    .string()
    .optional()
    .describe('Additional context to include in the decision'),
  status: z
    .enum(['proposed', 'accepted'])
    .optional()
    .default('proposed')
    .describe('Initial status of the decision'),
});

export type AccreteCreateDecisionInput = z.infer<typeof AccreteCreateDecisionInputSchema>;

/**
 * Structured result for create tool
 */
interface CreateStructuredResult {
  decisionId: string;
  filePath: string;
  title: string;
  type: string;
  status: string;
}

/**
 * T039: Generate decision content from template
 * Replaces placeholders with actual values
 */
function generateDecisionContent(
  template: string,
  type: DecisionType,
  number: number,
  title: string,
  context?: string,
): string {
  const paddedNumber = number.toString().padStart(3, '0');
  const prefix = type.toUpperCase();
  const decisionId = `${prefix}-${paddedNumber}`;
  const date = new Date().toISOString().split('T')[0];

  // Replace frontmatter placeholders
  let content = template
    .replace(/number: NNN/g, `number: ${number}`)
    .replace(/title: "Decision Title"/g, `title: "${title}"`)
    .replace(/date: YYYY-MM-DD/g, `date: ${date}`)
    .replace(/# [A-Z]+-NNN: Decision Title/g, `# ${decisionId}: ${title}`);

  // If context is provided, add it to the Context section
  if (context) {
    // Find the Context section and append the provided context
    const contextSectionPattern = /(## Context\n\n)/;
    const contextMatch = content.match(contextSectionPattern);
    if (contextMatch) {
      content = content.replace(
        contextSectionPattern,
        `$1> **From conversation**: ${context}\n\n`,
      );
    }
  }

  return content;
}

/**
 * Execute the create tool
 */
async function executeCreate(
  input: AccreteCreateDecisionInput,
  basePath: string,
): Promise<ToolResult> {
  mcpLogger.debug('Executing accrete_create_decision', {
    type: input.type,
    title: input.title,
    status: input.status,
  });

  try {
    const type = input.type as DecisionType;

    // T038: Get the next available number
    const number = await getNextNumber(type, basePath);
    const paddedNumber = number.toString().padStart(3, '0');
    const prefix = type.toUpperCase();
    const decisionId = `${prefix}-${paddedNumber}`;

    // Generate filename and path
    const filename = generateFilename(type, number, input.title);
    const typePath = getDecisionTypePath(type, basePath);
    const filePath = path.join(typePath, filename);
    const relativePath = `.decisions/${type}/${filename}`;

    // Ensure the directory exists
    await fs.createDirectory(typePath);

    // T039: Load template and generate content
    const template = await loadTemplate(type, basePath);

    let content: string;
    if (template) {
      // Use template-based generation
      content = generateDecisionContent(
        template,
        type,
        number,
        input.title,
        input.context,
      );

      // Update status if not proposed
      if (input.status && input.status !== 'proposed') {
        content = content.replace(/status: proposed/g, `status: ${input.status}`);
      }
    } else {
      // T040: Generate minimal content with frontmatter
      const frontmatter = generateFrontmatter({
        type,
        number,
        title: input.title,
        status: input.status,
      });

      const contextSection = input.context
        ? `## Context\n\n> **From conversation**: ${input.context}\n\n`
        : '## Context\n\n[Describe the context for this decision]\n\n';

      content = `${frontmatter}\n\n# ${decisionId}: ${input.title}\n\n${contextSection}## Decision\n\n[State the decision]\n\n## Consequences\n\n[Describe the consequences]\n`;
    }

    // Write the file
    await fs.writeFile(filePath, content);

    mcpLogger.info('Created decision record', {
      decisionId,
      filePath: relativePath,
    });

    // T041: Format success response
    const text = [
      'Created decision record:',
      '',
      `**${decisionId}: ${input.title}**`,
      `File: \`${relativePath}\``,
      `Status: ${capitalize(input.status || 'proposed')}`,
      '',
      'Would you like me to refine the decision content or mark it as accepted?',
    ].join('\n');

    const structuredContent: CreateStructuredResult = {
      decisionId,
      filePath: relativePath,
      title: input.title,
      type: input.type,
      status: input.status || 'proposed',
    };

    // T042: Note - File watcher will automatically pick up the new file
    // if watch_enabled is true in the MCP server config

    return {
      content: [{ type: 'text', text }],
      structuredContent: structuredContent as unknown as Record<string, unknown>,
    };
  } catch (error) {
    mcpLogger.error('Create tool error', {
      error: error instanceof Error ? error.message : String(error),
    });

    // Handle specific error cases
    if (error instanceof Error) {
      if (error.message.includes('EACCES') || error.message.includes('permission')) {
        return errorResult('Cannot write to .decisions/ directory. Check permissions.');
      }
      if (error.message.includes('ENOENT')) {
        return errorResult('Accrete not initialized. Run \'accrete init\' first.');
      }
    }

    return errorResult(
      error instanceof Error ? error.message : 'Failed to create decision',
    );
  }
}

/**
 * Capitalize first letter of a string
 */
function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

/**
 * Create and register the create tool with the MCP server
 */
export function createCreateTool(basePath: string): (server: McpServer) => void {
  return (server: McpServer) => {
    server.tool(
      'accrete_create_decision',
      'Create a new decision record (ADR, PDR, or SDR) from conversation context.',
      AccreteCreateDecisionInputSchema.shape,
      async (input) => {
        return executeCreate(input as AccreteCreateDecisionInput, basePath);
      },
    );

    mcpLogger.debug('Registered tool: accrete_create_decision');
  };
}
