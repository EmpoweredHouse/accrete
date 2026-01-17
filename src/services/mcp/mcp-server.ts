/**
 * T006, T007, T011: MCP Server Implementation
 *
 * Core MCP server class using stdio transport for Claude Code integration.
 * Handles:
 * - Server initialization and transport setup
 * - Resource and tool registration
 * - Configuration loading (YAML + env vars)
 * - Graceful shutdown on SIGINT/SIGTERM
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import {
  McpConfig,
  McpConfigSchema,
  McpConfigFileSchema,
  DEFAULT_MCP_CONFIG,
  MCP_CONFIG_FILE,
  MCP_ENV_VARS,
  mergeConfig,
  type LogLevel,
} from '../../models/mcp-config.js';
import { CONFIG_DIR } from '../../models/config.js';
import { mcpLogger, setLogLevel } from '../../utils/logger.js';
import { createDecisionResourceProvider, DecisionResourceProvider } from './resources/decisions.js';
import { createConfigResourceProvider, ConfigResourceProvider } from './resources/config.js';
import { createFileWatcher, FileWatcherService } from './file-watcher.js';
import { createQueryTool, createListTool, createGetTool, createContextTool, createCreateTool } from './tools/index.js';

/**
 * Server status enumeration
 */
export type ServerStatus = 'starting' | 'running' | 'stopping' | 'stopped';

/**
 * Server state tracking
 */
export interface ServerState {
  status: ServerStatus;
  startTime?: Date;
  config: McpConfig;
  decisionsLoaded: number;
}

/**
 * Accrete MCP Server
 *
 * Exposes decision records as MCP resources and tools to Claude Code.
 */
export class AccreteMcpServer {
  private server: McpServer;
  private transport: StdioServerTransport | null = null;
  private state: ServerState;
  private shutdownHandlers: Array<() => Promise<void>> = [];
  private basePath: string;
  private resourceProvider: DecisionResourceProvider | null = null;
  private configProvider: ConfigResourceProvider | null = null;
  private fileWatcher: FileWatcherService | null = null;

  constructor(basePath: string = process.cwd()) {
    this.basePath = basePath;
    this.state = {
      status: 'stopped',
      config: DEFAULT_MCP_CONFIG,
      decisionsLoaded: 0,
    };

    // Create MCP server instance with instructions for Claude Code auto-discovery
    this.server = new McpServer(
      {
        name: 'accrete',
        version: '1.0.0',
      },
      {
        instructions: `Use this server to access project decision records (ADRs, PDRs, SDRs).

**Auto-query when:**
- Making architectural or technology decisions
- Before implementing significant features or changes
- When past context about project decisions would inform current work
- Discussing system design, patterns, or trade-offs

**Proactive Decision Detection:**
When you observe these patterns, interrupt to offer documentation:

Decision indicators:
- Commitment: "we'll use", "let's go with", "decided on", "going forward"
- Comparative choice: "X over Y", "instead of", "rather than"
- Trade-off resolution: after pros/cons discussion, reaching conclusion

When detected, classify BEFORE suggesting:
1. What is being decided? (the SUBJECT, not implementation method)
2. Is the subject about:
   - Technical approach (how to build) → ADR
   - User behavior/experience (what users see/do) → PDR
   - Business/market direction (why we build) → SDR

Then respond with reasoning:
"📋 This looks like a decision about [subject].
   Since it's about [user experience/technical approach/business direction], it's a **[type]**.
   Would you like to document: **[title]**?"

Type keywords (for reference, but SUBJECT determines type):
- ADR: database, API, framework, caching, schema, protocol
- PDR: user flow, UX, feature behavior, interaction, confirmation
- SDR: market, positioning, competition, growth, pricing

IMPORTANT: Implementation method doesn't determine type.
"Use MCP instructions for X" could be ADR, PDR, or SDR depending on what X is about.

Do NOT interrupt for:
- Implementation details (coding approach)
- Exploratory questions (gathering info)
- Micro-decisions (variable names, file paths)
- When user says "just exploring" or "don't document this"

If user confirms, use accrete_create_decision with inferred type and title.

**Available tools:**
- accrete_query: Semantic search across all decisions
- accrete_context: Get contextual summary for a topic
- accrete_get_decision: Retrieve specific decision by ID (e.g., ADR-001)
- accrete_list_decisions: Browse decisions with filtering
- accrete_create_decision: Record new decisions from conversation`,
      }
    );
  }

  /**
   * Get the resource provider for external access
   */
  getResourceProvider(): DecisionResourceProvider | null {
    return this.resourceProvider;
  }

  /**
   * Get the file watcher for external access
   */
  getFileWatcher(): FileWatcherService | null {
    return this.fileWatcher;
  }

  /**
   * Get current server state
   */
  getState(): ServerState {
    return { ...this.state };
  }

  /**
   * Get the underlying MCP server instance for resource/tool registration
   */
  getMcpServer(): McpServer {
    return this.server;
  }

  /**
   * T007: Load configuration from YAML file and environment variables
   *
   * Priority order:
   * 1. Environment variables (highest)
   * 2. .accrete/mcp-config.yml
   * 3. Default values (lowest)
   */
  async loadConfig(customConfigPath?: string): Promise<McpConfig> {
    let fileConfig: Partial<McpConfig> = {};

    // Determine config file path
    const configPath = customConfigPath
      || process.env[MCP_ENV_VARS.MCP_CONFIG]
      || path.join(this.basePath, CONFIG_DIR, MCP_CONFIG_FILE);

    // Try to load config file
    if (fs.existsSync(configPath)) {
      try {
        const content = fs.readFileSync(configPath, 'utf-8');
        const parsed = yaml.load(content);
        const validated = McpConfigFileSchema.safeParse(parsed);

        if (validated.success && validated.data.mcp) {
          fileConfig = validated.data.mcp;
          mcpLogger.debug('Loaded config from file', { path: configPath });
        } else if (!validated.success) {
          mcpLogger.warn('Invalid config file, using defaults', {
            path: configPath,
            error: validated.error.message,
          });
        }
      } catch (err) {
        mcpLogger.warn('Failed to load config file', {
          path: configPath,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    } else {
      mcpLogger.debug('No config file found, using defaults', { path: configPath });
    }

    // T007: Apply environment variable overrides
    const envOverrides: Partial<McpConfig> = {};

    const envLogLevel = process.env[MCP_ENV_VARS.LOG_LEVEL];
    if (envLogLevel) {
      const level = envLogLevel.toLowerCase();
      if (['debug', 'info', 'warn', 'error'].includes(level)) {
        envOverrides.log_level = level as LogLevel;
      }
    }

    // Merge all config sources
    const config = mergeConfig(fileConfig, envOverrides);

    // Validate final config
    const validated = McpConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new Error(`Invalid configuration: ${validated.error.message}`);
    }

    this.state.config = validated.data;
    return validated.data;
  }

  /**
   * Register a shutdown handler
   * Called during graceful shutdown
   */
  onShutdown(handler: () => Promise<void>): void {
    this.shutdownHandlers.push(handler);
  }

  /**
   * T011: Setup signal handlers for graceful shutdown
   */
  private setupSignalHandlers(): void {
    const handleShutdown = async (signal: string) => {
      mcpLogger.info(`Received ${signal}, initiating graceful shutdown...`);
      await this.stop();
      process.exit(0);
    };

    process.on('SIGINT', () => handleShutdown('SIGINT'));
    process.on('SIGTERM', () => handleShutdown('SIGTERM'));

    // Handle uncaught errors
    process.on('uncaughtException', (error) => {
      mcpLogger.error('Uncaught exception', { error: error.message, stack: error.stack });
      this.stop().finally(() => process.exit(1));
    });

    process.on('unhandledRejection', (reason) => {
      mcpLogger.error('Unhandled rejection', {
        reason: reason instanceof Error ? reason.message : String(reason),
      });
    });
  }

  /**
   * Start the MCP server with stdio transport
   *
   * @param options - Server options
   * @param options.configPath - Custom config file path
   * @param options.watch - Enable file watching (default: from config)
   */
  async start(options: { configPath?: string; watch?: boolean } = {}): Promise<void> {
    if (this.state.status === 'running') {
      mcpLogger.warn('Server is already running');
      return;
    }

    this.state.status = 'starting';
    mcpLogger.info('Accrete MCP Server starting...');

    try {
      // Load configuration
      const config = await this.loadConfig(options.configPath);

      // Configure logger with loaded settings
      setLogLevel(config.log_level);
      mcpLogger.info('Configuration loaded', {
        log_level: config.log_level,
        max_decisions: config.max_decisions_in_context,
        watch_enabled: options.watch ?? config.watch_enabled,
      });

      // Setup signal handlers
      this.setupSignalHandlers();

      // T019: Initialize and register decision resources
      this.resourceProvider = createDecisionResourceProvider(this.basePath, config);
      await this.resourceProvider.refresh();
      this.resourceProvider.register(this.server);
      this.state.decisionsLoaded = this.resourceProvider.getAllDecisions().length;

      mcpLogger.info(`Indexed ${this.state.decisionsLoaded} decisions`);

      // T049: Initialize and register config resource
      this.configProvider = createConfigResourceProvider(config);
      this.configProvider.register(this.server);
      mcpLogger.debug('Config resource registered');

      // T028, T035, T043: Register MCP tools
      createQueryTool(this.basePath)(this.server);
      createListTool(this.basePath)(this.server);
      createGetTool(this.basePath)(this.server);
      createContextTool(this.basePath)(this.server);
      createCreateTool(this.basePath)(this.server);
      mcpLogger.info('Registered MCP tools: accrete_query, accrete_list_decisions, accrete_get_decision, accrete_context, accrete_create_decision');

      // T018: Setup file watcher with resource list change notifications
      const watchEnabled = options.watch ?? config.watch_enabled;
      if (watchEnabled) {
        this.fileWatcher = createFileWatcher({
          basePath: this.basePath,
          debounceMs: config.watch_debounce_ms,
          enabled: true,
        });

        // Connect file watcher to resource provider
        this.fileWatcher.on(async (event, filePath, decisionId) => {
          mcpLogger.debug(`File ${event}: ${filePath}`, { decisionId });

          if (event === 'unlink' && decisionId) {
            this.resourceProvider?.removeDecision(decisionId);
          } else {
            await this.resourceProvider?.updateDecision(filePath);
          }

          // Update decision count
          if (this.resourceProvider) {
            this.state.decisionsLoaded = this.resourceProvider.getAllDecisions().length;
          }

          // Emit resource list changed notification
          // Note: MCP SDK will handle notifying connected clients
        });

        await this.fileWatcher.start();

        // Register file watcher shutdown handler
        this.onShutdown(async () => {
          if (this.fileWatcher) {
            await this.fileWatcher.stop();
          }
        });

        mcpLogger.info('File watcher active');
      }

      // Create stdio transport
      this.transport = new StdioServerTransport();

      // Connect server to transport
      await this.server.connect(this.transport);

      this.state.status = 'running';
      this.state.startTime = new Date();

      mcpLogger.info('MCP server ready, awaiting connections...');
    } catch (error) {
      this.state.status = 'stopped';
      mcpLogger.error('Failed to start server', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * T011: Graceful shutdown
   */
  async stop(): Promise<void> {
    if (this.state.status === 'stopped' || this.state.status === 'stopping') {
      return;
    }

    this.state.status = 'stopping';
    mcpLogger.info('Stopping MCP server...');

    // Run all registered shutdown handlers
    for (const handler of this.shutdownHandlers) {
      try {
        await handler();
      } catch (error) {
        mcpLogger.error('Shutdown handler error', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // Close transport
    if (this.transport) {
      try {
        await this.transport.close();
      } catch (error) {
        mcpLogger.debug('Transport close error (expected)', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
      this.transport = null;
    }

    this.state.status = 'stopped';
    mcpLogger.info('MCP server stopped');
  }
}

/**
 * Create and configure an Accrete MCP server instance
 */
export function createMcpServer(basePath?: string): AccreteMcpServer {
  return new AccreteMcpServer(basePath);
}
