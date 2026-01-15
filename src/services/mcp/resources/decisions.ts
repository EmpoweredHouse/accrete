/**
 * T012-T017: Decision Resources Provider
 *
 * Exposes decision records as MCP resources for automatic context injection.
 *
 * URI Patterns:
 * - accrete://decisions          - List all decisions
 * - accrete://decisions/{type}   - List decisions by type (adr, pdr, sdr)
 * - accrete://decisions/{type}/{number} - Specific decision content
 * - accrete://decisions/tag/{tag} - Decisions by tag
 */

import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { DocumentProcessor } from '../../index/document-processor.js';
import type { DecisionRecord } from '../../../models/decision-record.js';
import type { McpConfig } from '../../../models/mcp-config.js';
import { mcpLogger } from '../../../utils/logger.js';

/**
 * Decision summary for list resources
 */
interface DecisionSummary {
  id: string;
  title: string;
  type: string;
  status: string;
  date: string;
  tags: string[];
  uri: string;
}

/**
 * Cache for decision records
 */
interface DecisionCache {
  decisions: Map<string, DecisionRecord>;
  lastRefresh: Date;
}

/**
 * Decision resources provider
 */
export class DecisionResourceProvider {
  private processor: DocumentProcessor;
  private cache: DecisionCache;
  private config: McpConfig;

  constructor(basePath: string, config: McpConfig) {
    this.processor = new DocumentProcessor(basePath);
    this.config = config;
    this.cache = {
      decisions: new Map(),
      lastRefresh: new Date(0),
    };
  }

  /**
   * Refresh the decision cache
   */
  async refresh(): Promise<void> {
    mcpLogger.debug('Refreshing decision cache');

    const paths = await this.processor.discover();
    const newCache = new Map<string, DecisionRecord>();

    for (const path of paths) {
      try {
        const decision = await this.processor.parse(path);

        // T017: Apply status filtering
        if (!this.shouldInclude(decision)) {
          continue;
        }

        newCache.set(decision.id, decision);
      } catch (error) {
        mcpLogger.warn(`Failed to parse decision: ${path}`, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    this.cache.decisions = newCache;
    this.cache.lastRefresh = new Date();

    mcpLogger.info('Decision cache refreshed', {
      count: newCache.size,
    });
  }

  /**
   * T017: Check if a decision should be included based on config
   */
  private shouldInclude(decision: DecisionRecord): boolean {
    // Check status filter
    if (this.config.include_statuses.length > 0) {
      if (!this.config.include_statuses.includes(decision.status as any)) {
        return false;
      }
    }

    // Check deprecated filter
    if (this.config.exclude_deprecated) {
      if (decision.status === 'deprecated' || decision.status === 'superseded') {
        return false;
      }
    }

    return true;
  }

  /**
   * Get all cached decisions
   */
  getAllDecisions(): DecisionRecord[] {
    return Array.from(this.cache.decisions.values());
  }

  /**
   * Get decisions by type
   */
  getDecisionsByType(type: string): DecisionRecord[] {
    return this.getAllDecisions().filter(
      (d) => d.type.toLowerCase() === type.toLowerCase()
    );
  }

  /**
   * T016: Get decisions by tag
   */
  getDecisionsByTag(tag: string): DecisionRecord[] {
    return this.getAllDecisions().filter((d) =>
      d.tags.some((t) => t.toLowerCase() === tag.toLowerCase())
    );
  }

  /**
   * T13: Get a specific decision by ID
   */
  getDecision(type: string, number: string): DecisionRecord | undefined {
    const id = `${type.toUpperCase()}-${number.padStart(3, '0')}`;
    return this.cache.decisions.get(id);
  }

  /**
   * Convert decision to summary format
   */
  private toSummary(decision: DecisionRecord): DecisionSummary {
    return {
      id: decision.id,
      title: decision.title,
      type: decision.type,
      status: decision.status,
      date: decision.date,
      tags: decision.tags,
      uri: `accrete://decisions/${decision.type.toLowerCase()}/${decision.id.split('-')[1]}`,
    };
  }

  /**
   * T14: Generate decision list as JSON
   */
  getDecisionListJson(type?: string): string {
    const decisions = type
      ? this.getDecisionsByType(type)
      : this.getAllDecisions();

    const summaries = decisions.map((d) => this.toSummary(d));

    // Apply max_decisions_in_context limit
    const limited = summaries.slice(0, this.config.max_decisions_in_context);

    return JSON.stringify(limited, null, 2);
  }

  /**
   * T14: Generate tag list as JSON
   */
  getDecisionsByTagJson(tag: string): string {
    const decisions = this.getDecisionsByTag(tag);
    const summaries = decisions.map((d) => this.toSummary(d));
    const limited = summaries.slice(0, this.config.max_decisions_in_context);
    return JSON.stringify(limited, null, 2);
  }

  /**
   * T15: Get decision content as markdown
   */
  getDecisionContent(type: string, number: string): string | undefined {
    const decision = this.getDecision(type, number);
    if (!decision) {
      return undefined;
    }

    // Rebuild full markdown with frontmatter
    const frontmatter = [
      '---',
      `type: ${decision.type}`,
      `number: ${parseInt(number)}`,
      `title: ${decision.title}`,
      `status: ${decision.status}`,
      `date: ${decision.date}`,
      `authors: [${decision.authors.map((a) => `"${a}"`).join(', ')}]`,
      `tags: [${decision.tags.map((t) => `"${t}"`).join(', ')}]`,
    ];

    if (decision.supersedes) {
      frontmatter.push(`supersedes: ${decision.supersedes}`);
    }
    if (decision.supersededBy) {
      frontmatter.push(`superseded_by: ${decision.supersededBy}`);
    }

    frontmatter.push('---');
    frontmatter.push('');
    frontmatter.push(decision.content);

    return frontmatter.join('\n');
  }

  /**
   * T19: Register resources with MCP server
   */
  register(server: McpServer): void {
    mcpLogger.info('Registering decision resources');

    // Static resource: all decisions list
    server.resource(
      'decisions-list',
      'accrete://decisions',
      {
        description: 'List of all decision records in this repository',
        mimeType: 'application/json',
      },
      async () => ({
        contents: [
          {
            uri: 'accrete://decisions',
            mimeType: 'application/json',
            text: this.getDecisionListJson(),
          },
        ],
      })
    );

    // Resource template for decisions by type
    server.resource(
      'decisions-by-type',
      new ResourceTemplate('accrete://decisions/{type}', {
        list: async () => ({
          resources: ['adr', 'pdr', 'sdr'].map((type) => ({
            uri: `accrete://decisions/${type}`,
            name: `${type.toUpperCase()} Decision Records`,
          })),
        }),
      }),
      async (uri: URL, variables: Record<string, string | string[]>) => {
        const type = Array.isArray(variables.type) ? variables.type[0] : variables.type;
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: this.getDecisionListJson(type),
            },
          ],
        };
      }
    );

    // T13: Resource template for specific decision
    server.resource(
      'decision-content',
      new ResourceTemplate('accrete://decisions/{type}/{number}', {
        list: async () => ({
          resources: this.getAllDecisions().map((d) => ({
            uri: `accrete://decisions/${d.type.toLowerCase()}/${d.id.split('-')[1]}`,
            name: `${d.id}: ${d.title}`,
          })),
        }),
      }),
      async (uri: URL, variables: Record<string, string | string[]>) => {
        const type = Array.isArray(variables.type) ? variables.type[0] : variables.type;
        const number = Array.isArray(variables.number) ? variables.number[0] : variables.number;
        const content = this.getDecisionContent(type, number);

        if (!content) {
          throw new Error(`Decision ${type.toUpperCase()}-${number} not found`);
        }

        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'text/markdown',
              text: content,
            },
          ],
        };
      }
    );

    // T16: Resource template for decisions by tag
    server.resource(
      'decisions-by-tag',
      new ResourceTemplate('accrete://decisions/tag/{tag}', {
        list: async () => {
          // Get unique tags from all decisions
          const allTags = new Set<string>();
          for (const decision of this.getAllDecisions()) {
            for (const tag of decision.tags) {
              allTags.add(tag);
            }
          }
          return {
            resources: Array.from(allTags).map((tag) => ({
              uri: `accrete://decisions/tag/${tag}`,
              name: `Decisions tagged: ${tag}`,
            })),
          };
        },
      }),
      async (uri: URL, variables: Record<string, string | string[]>) => {
        const tag = Array.isArray(variables.tag) ? variables.tag[0] : variables.tag;
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: this.getDecisionsByTagJson(tag),
            },
          ],
        };
      }
    );

    mcpLogger.debug('Decision resources registered');
  }

  /**
   * Update a single decision in the cache (for file watcher updates)
   */
  async updateDecision(filePath: string): Promise<void> {
    try {
      const decision = await this.processor.parse(filePath);

      if (this.shouldInclude(decision)) {
        this.cache.decisions.set(decision.id, decision);
        mcpLogger.debug('Decision updated in cache', { id: decision.id });
      } else {
        // Remove if it no longer matches filters
        this.cache.decisions.delete(decision.id);
      }
    } catch (error) {
      mcpLogger.warn(`Failed to update decision: ${filePath}`, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Remove a decision from cache (for file watcher deletes)
   */
  removeDecision(decisionId: string): void {
    this.cache.decisions.delete(decisionId);
    mcpLogger.debug('Decision removed from cache', { id: decisionId });
  }
}

/**
 * Create a decision resource provider
 */
export function createDecisionResourceProvider(
  basePath: string,
  config: McpConfig
): DecisionResourceProvider {
  return new DecisionResourceProvider(basePath, config);
}
