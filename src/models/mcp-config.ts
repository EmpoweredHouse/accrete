/**
 * T004: MCP Configuration Model
 *
 * Defines the configuration schema for the MCP server.
 * Configuration is loaded from .accrete/mcp-config.yml with environment variable overrides.
 */

import { z } from 'zod';

// Log levels supported by MCP server
export const LogLevel = z.enum(['debug', 'info', 'warn', 'error']);
export type LogLevel = z.infer<typeof LogLevel>;

// Decision statuses that can be included
export const DecisionStatus = z.enum(['proposed', 'accepted', 'deprecated', 'superseded']);
export type DecisionStatus = z.infer<typeof DecisionStatus>;

/**
 * Zod schema for MCP configuration
 * Used for runtime validation of config files and environment variables
 */
export const McpConfigSchema = z.object({
  log_level: LogLevel
    .default('info')
    .describe('Logging verbosity: debug, info, warn, error'),

  max_decisions_in_context: z.number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe('Maximum decisions in automatic context'),

  include_statuses: z.array(DecisionStatus)
    .default(['accepted'])
    .describe('Decision statuses to include in resources'),

  exclude_deprecated: z.boolean()
    .default(true)
    .describe('Whether to exclude deprecated decisions'),

  watch_enabled: z.boolean()
    .default(true)
    .describe('Enable file watching for live updates'),

  watch_debounce_ms: z.number()
    .int()
    .min(100)
    .max(5000)
    .default(500)
    .describe('Debounce time for file change events in milliseconds'),
});

/**
 * TypeScript interface for MCP configuration
 * Derived from Zod schema for type safety
 */
export type McpConfig = z.infer<typeof McpConfigSchema>;

/**
 * Default MCP configuration values
 */
export const DEFAULT_MCP_CONFIG: McpConfig = {
  log_level: 'info',
  max_decisions_in_context: 20,
  include_statuses: ['accepted'],
  exclude_deprecated: true,
  watch_enabled: true,
  watch_debounce_ms: 500,
};

/**
 * MCP configuration file name
 */
export const MCP_CONFIG_FILE = 'mcp-config.yml';

/**
 * Environment variable prefix for MCP config overrides
 */
export const MCP_ENV_PREFIX = 'ACCRETE_';

/**
 * Environment variable mappings
 */
export const MCP_ENV_VARS = {
  LOG_LEVEL: `${MCP_ENV_PREFIX}LOG_LEVEL`,
  MCP_CONFIG: `${MCP_ENV_PREFIX}MCP_CONFIG`,
} as const;

/**
 * YAML structure for mcp-config.yml file
 * The 'mcp:' key wraps the configuration
 */
export const McpConfigFileSchema = z.object({
  mcp: McpConfigSchema.partial(),
});

export type McpConfigFile = z.infer<typeof McpConfigFileSchema>;

/**
 * Validate and parse raw config object
 * @param raw - Raw configuration object (e.g., from YAML)
 * @returns Validated McpConfig with defaults applied
 */
export function parseConfig(raw: unknown): McpConfig {
  const result = McpConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Invalid MCP configuration: ${result.error.message}`);
  }
  return result.data;
}

/**
 * Merge configuration from multiple sources
 * Priority: env vars > file config > defaults
 */
export function mergeConfig(
  fileConfig: Partial<McpConfig> = {},
  envOverrides: Partial<McpConfig> = {}
): McpConfig {
  return {
    ...DEFAULT_MCP_CONFIG,
    ...fileConfig,
    ...envOverrides,
  };
}
