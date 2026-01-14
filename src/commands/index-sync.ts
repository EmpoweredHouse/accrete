/**
 * T042: Index sync command implementation
 *
 * Synchronize the semantic index with filesystem changes.
 */

import type { Command } from 'commander';
import { IndexService } from '../services/index/index-service.js';
import { logError, bold } from '../utils/errors.js';

interface IndexSyncOptions {
  verbose?: boolean;
}

/**
 * Execute index sync
 */
async function executeIndexSync(options: IndexSyncOptions): Promise<void> {
  const basePath = process.cwd();
  const indexService = new IndexService(basePath);

  try {
    // Check if initialized
    const status = await indexService.status();

    if (!status.initialized) {
      logError('Semantic index not initialized. Run "accrete index init" first.');
      process.exit(1);
    }

    if (options.verbose) {
      console.log('');
      console.log(bold('Syncing semantic index...'));
      console.log('');
    }

    // Sync index
    const result = await indexService.sync();

    console.log('');
    console.log(
      `✓ Added: ${result.added} | Updated: ${result.updated} | Removed: ${result.removed} | Unchanged: ${result.unchanged}`,
    );
    console.log('');

    if (options.verbose) {
      const total = result.added + result.updated + result.removed + result.unchanged;
      console.log(`Total documents: ${total}`);
      console.log('');
    }
  } finally {
    // Close the database connection to prevent segfault on exit
    await indexService.close();
  }
}

/**
 * Register the index sync command
 */
export function registerIndexSyncCommand(indexCommand: Command): void {
  indexCommand
    .command('sync')
    .description('Synchronize index with filesystem changes')
    .option('-v, --verbose', 'Show detailed output')
    .action(async (options: IndexSyncOptions) => {
      try {
        await executeIndexSync(options);
      } catch (err) {
        logError(err instanceof Error ? err.message : 'Sync failed');
        process.exit(1);
      }
    });
}
