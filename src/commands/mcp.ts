/**
 * T009, T020, T044-T047: MCP command group
 *
 * Groups all MCP server subcommands under `accrete mcp`:
 * - start: Start the MCP server for Claude Code integration
 * - status: Check MCP server configuration and show setup instructions
 * - config: Initialize or display MCP configuration
 *
 * Exit codes:
 * - 0: Success / Server stopped normally (SIGINT/SIGTERM)
 * - 1: Initialization error
 * - 2: Configuration error
 * - 3: Runtime error
 */

import type { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import {
  CONFIG_DIR,
} from '../models/config.js';
import {
  DEFAULT_MCP_CONFIG,
  MCP_CONFIG_FILE,
  McpConfigFileSchema,
  type McpConfig,
} from '../models/mcp-config.js';
import { createMcpServer } from '../services/mcp/mcp-server.js';
import {
  logSuccess,
  logError,
  logInfo,
  filepath,
  bold,
} from '../utils/errors.js';
import * as configService from '../services/config.js';

/**
 * T020: Start command options
 */
interface StartOptions {
  logLevel?: string;
  config?: string;
  noWatch?: boolean;
}

/**
 * T044-T047: Config command options
 */
interface ConfigOptions {
  init?: boolean;
  show?: boolean;
}

/**
 * T020: Start the MCP server
 *
 * The server internally handles:
 * - Configuration loading (YAML + env vars)
 * - Decision resource initialization
 * - File watching with debouncing
 * - Graceful shutdown on SIGINT/SIGTERM
 */
async function startMcpServer(options: StartOptions): Promise<void> {
  const basePath = process.cwd();

  // Check if Accrete is initialized
  const isInit = await configService.isInitialized(basePath);
  if (!isInit) {
    logError('Accrete is not initialized in this directory.');
    console.log("\nRun 'accrete init' first.");
    process.exit(1);
  }

  try {
    // Create and start MCP server
    // Server handles resources, file watching, and shutdown internally
    const server = createMcpServer(basePath);

    await server.start({
      configPath: options.config,
      watch: !options.noWatch,
    });
  } catch (error) {
    logError(`Failed to start MCP server: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(3);
  }
}

/**
 * T044-T045: Show MCP status and configuration instructions
 */
async function showMcpStatus(): Promise<void> {
  const basePath = process.cwd();
  const configPath = path.join(basePath, CONFIG_DIR, MCP_CONFIG_FILE);

  // Check if config file exists
  const hasConfig = fs.existsSync(configPath);

  if (!hasConfig) {
    console.log(bold('MCP Server Status:') + ' Not Configured\n');
    console.log('To configure Claude Code to use the Accrete MCP server:\n');
    console.log('1. Add to your Claude Code MCP settings:\n');
    console.log('   {');
    console.log('     "mcpServers": {');
    console.log('       "accrete": {');
    console.log('         "command": "npx",');
    console.log('         "args": ["accrete", "mcp", "start"]');
    console.log('       }');
    console.log('     }');
    console.log('   }\n');
    console.log('2. Restart Claude Code to connect to the server.\n');
    console.log("Run 'accrete mcp start' to test the server manually.");
    console.log("Run 'accrete mcp config --init' to create a configuration file.");
    return;
  }

  // Load and display configuration
  let config: Partial<McpConfig> = {};
  try {
    const content = fs.readFileSync(configPath, 'utf-8');
    const parsed = yaml.load(content);
    const validated = McpConfigFileSchema.safeParse(parsed);
    if (validated.success && validated.data.mcp) {
      config = validated.data.mcp;
    }
  } catch {
    // Use defaults if config is invalid
  }

  const finalConfig = { ...DEFAULT_MCP_CONFIG, ...config };

  console.log(bold('MCP Server Status:') + ' Configured\n');
  console.log('Configuration:');
  console.log(`  Log Level: ${finalConfig.log_level}`);
  console.log(`  Max Decisions: ${finalConfig.max_decisions_in_context}`);
  console.log(`  Include Statuses: ${finalConfig.include_statuses.join(', ')}`);
  console.log(`  File Watching: ${finalConfig.watch_enabled ? 'enabled' : 'disabled'}`);
  console.log('');

  // Try to get decision count from filesystem
  const decisionsPath = path.join(basePath, '.decisions');
  if (fs.existsSync(decisionsPath)) {
    const adrPath = path.join(decisionsPath, 'adr');
    const pdrPath = path.join(decisionsPath, 'pdr');
    const sdrPath = path.join(decisionsPath, 'sdr');

    const countFiles = (dir: string): number => {
      if (!fs.existsSync(dir)) return 0;
      return fs.readdirSync(dir).filter(f => f.endsWith('.md')).length;
    };

    const adrCount = countFiles(adrPath);
    const pdrCount = countFiles(pdrPath);
    const sdrCount = countFiles(sdrPath);
    const total = adrCount + pdrCount + sdrCount;

    console.log('Decision Index:');
    console.log(`  ADRs: ${adrCount}`);
    console.log(`  PDRs: ${pdrCount}`);
    console.log(`  SDRs: ${sdrCount}`);
    console.log(`  Total: ${total}`);
  }
}

/**
 * T046: Create default MCP configuration file
 */
async function initMcpConfig(): Promise<void> {
  const basePath = process.cwd();
  const configDir = path.join(basePath, CONFIG_DIR);
  const configPath = path.join(configDir, MCP_CONFIG_FILE);

  // Check if already exists
  if (fs.existsSync(configPath)) {
    logInfo(`Configuration file already exists: ${filepath(configPath)}`);
    console.log("\nUse 'accrete mcp config --show' to view current settings.");
    return;
  }

  // Ensure config directory exists
  if (!fs.existsSync(configDir)) {
    logError('Accrete is not initialized in this directory.');
    console.log("\nRun 'accrete init' first.");
    process.exit(2);
  }

  // Create default config
  const defaultYaml = `# Accrete MCP Server Configuration
# See: https://github.com/appunite/accrete/docs/mcp-configuration.md

mcp:
  # Logging verbosity: debug, info, warn, error
  log_level: info

  # Maximum decisions in automatic context
  max_decisions_in_context: 20

  # Decision statuses to include in resources
  include_statuses:
    - accepted

  # Exclude deprecated decisions from context
  exclude_deprecated: true

  # Enable file watching for live updates
  watch_enabled: true

  # Debounce time for file change events (milliseconds)
  watch_debounce_ms: 500
`;

  fs.writeFileSync(configPath, defaultYaml, 'utf-8');

  logSuccess(`Created MCP configuration file: ${filepath(configPath)}`);
  console.log('\nDefault settings:');
  console.log('  log_level: info');
  console.log('  max_decisions_in_context: 20');
  console.log('  include_statuses: [accepted]');
  console.log('  exclude_deprecated: true');
  console.log('  watch_enabled: true');
  console.log(`\nEdit ${filepath(MCP_CONFIG_FILE)} to customize behavior.`);
}

/**
 * T047: Display current MCP configuration
 */
async function showMcpConfig(): Promise<void> {
  const basePath = process.cwd();
  const configPath = path.join(basePath, CONFIG_DIR, MCP_CONFIG_FILE);

  if (!fs.existsSync(configPath)) {
    logInfo('No configuration file found. Using defaults.\n');
    console.log("Run 'accrete mcp config --init' to create a configuration file.\n");
  } else {
    const content = fs.readFileSync(configPath, 'utf-8');
    console.log(content);
  }
}

/**
 * Handle config subcommand
 */
async function handleConfigCommand(options: ConfigOptions): Promise<void> {
  if (options.init) {
    await initMcpConfig();
  } else if (options.show) {
    await showMcpConfig();
  } else {
    // Default to showing help
    console.log('Usage: accrete mcp config [options]\n');
    console.log('Options:');
    console.log('  --init   Create default configuration file');
    console.log('  --show   Display current configuration');
  }
}

/**
 * T009: Register the mcp command group with all subcommands
 */
export function registerMcpCommand(program: Command): void {
  const mcpCommand = program
    .command('mcp')
    .description('Manage the MCP server for Claude Code integration');

  // T020: Start subcommand
  mcpCommand
    .command('start')
    .description('Start the MCP server for Claude Code integration')
    .option('--log-level <level>', 'Log level: debug, info, warn, error')
    .option('--config <path>', 'Path to configuration file')
    .option('--no-watch', 'Disable file watching')
    .action(async (options: StartOptions) => {
      await startMcpServer(options);
    });

  // T044-T045: Status subcommand
  mcpCommand
    .command('status')
    .description('Check MCP server configuration and setup instructions')
    .action(async () => {
      await showMcpStatus();
    });

  // T046-T047: Config subcommand
  mcpCommand
    .command('config')
    .description('Initialize or display MCP configuration')
    .option('--init', 'Create default configuration file')
    .option('--show', 'Display current configuration')
    .action(async (options: ConfigOptions) => {
      await handleConfigCommand(options);
    });
}
