/**
 * T015, T016: Accrete CLI entry point
 *
 * Main entry point for the Accrete CLI application.
 * Registers commands and handles global options.
 */

import { Command } from 'commander';
import { registerInitCommand } from './commands/init.js';
import { registerStatusCommand } from './commands/status.js';
import { registerSearchCommand } from './commands/search.js';
import { registerIndexCommand } from './commands/index.js';
import { registerImpactCommand } from './commands/impact.js';
import { registerChainCommand } from './commands/chain.js';
import { registerPathCommand } from './commands/path.js';
import { registerConflictCommand } from './commands/conflict.js';
import { registerMcpCommand } from './commands/mcp.js';
import { registerBenchmarkCommand } from './commands/benchmark.js';

// Get version from package.json
const VERSION = '1.0.0';

// Create the main program
const program = new Command();

// T016: Configure program with global options
program
  .name('accrete')
  .description('CLI tool for compound knowledge management with decision records')
  .version(VERSION, '-v, --version', 'Display version number')
  .helpOption('-h, --help', 'Display help information');

// T024: Register init command
registerInitCommand(program);

// T040: Register status command
registerStatusCommand(program);

// T029: Register search command
registerSearchCommand(program);

// T043: Register index command group
registerIndexCommand(program);

// T035: Register impact command
registerImpactCommand(program);

// T044: Register chain command
registerChainCommand(program);

// T059: Register path command
registerPathCommand(program);

// T025: Register conflict command group
registerConflictCommand(program);

// T009-T010: Register MCP command group
registerMcpCommand(program);

// Benchmark command group
registerBenchmarkCommand(program);

// Parse arguments and run
program.parse(process.argv);

// Export for testing
export { program };
