/**
 * T043: Index command group
 *
 * Groups all index management subcommands under `accrete index`.
 */

import type { Command } from 'commander';
import { registerIndexInitCommand } from './index-init.js';
import { registerIndexRebuildCommand } from './index-rebuild.js';
import { registerIndexStatusCommand } from './index-status.js';
import { registerIndexSyncCommand } from './index-sync.js';

/**
 * Register the index command group with all subcommands
 *
 * Exit codes (T044):
 * - 0: Success
 * - 1: Not initialized / Already exists
 * - 2: No records found / Partial failure
 */
export function registerIndexCommand(program: Command): void {
  const indexCommand = program
    .command('index')
    .description('Manage the semantic search index');

  // Register subcommands
  registerIndexInitCommand(indexCommand);
  registerIndexRebuildCommand(indexCommand);
  registerIndexStatusCommand(indexCommand);
  registerIndexSyncCommand(indexCommand);
}
