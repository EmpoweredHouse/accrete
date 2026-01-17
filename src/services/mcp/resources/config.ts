/**
 * T048: Configuration Resource Provider
 *
 * Exposes MCP server configuration as an MCP resource for visibility.
 * URI: accrete://config
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpConfig } from '../../../models/mcp-config.js';
import { mcpLogger } from '../../../utils/logger.js';

/**
 * Config resource provider
 */
export class ConfigResourceProvider {
  private config: McpConfig;

  constructor(config: McpConfig) {
    this.config = config;
  }

  /**
   * Update the config reference
   */
  updateConfig(config: McpConfig): void {
    this.config = config;
  }

  /**
   * Get config as JSON
   */
  getConfigJson(): string {
    const displayConfig = {
      log_level: this.config.log_level,
      max_decisions_in_context: this.config.max_decisions_in_context,
      include_statuses: this.config.include_statuses,
      exclude_deprecated: this.config.exclude_deprecated,
      watch_enabled: this.config.watch_enabled,
      watch_debounce_ms: this.config.watch_debounce_ms,
    };

    return JSON.stringify(displayConfig, null, 2);
  }

  /**
   * Register resources with MCP server
   */
  register(server: McpServer): void {
    mcpLogger.info('Registering config resource');

    // Static resource: current configuration
    server.resource(
      'config',
      'accrete://config',
      {
        description: 'Current MCP server configuration settings',
        mimeType: 'application/json',
      },
      async () => ({
        contents: [
          {
            uri: 'accrete://config',
            mimeType: 'application/json',
            text: this.getConfigJson(),
          },
        ],
      })
    );

    mcpLogger.debug('Config resource registered');
  }
}

/**
 * Create a config resource provider
 */
export function createConfigResourceProvider(config: McpConfig): ConfigResourceProvider {
  return new ConfigResourceProvider(config);
}
