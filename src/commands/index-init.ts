/**
 * T039: Index init command implementation
 *
 * Initialize the semantic index and perform initial indexing.
 */

import type { Command } from 'commander';
import { IndexService } from '../services/index/index-service.js';
import { logError, bold } from '../utils/errors.js';

interface IndexInitOptions {
  force?: boolean;
  verbose?: boolean;
}

/**
 * Execute index initialization
 */
async function executeIndexInit(options: IndexInitOptions): Promise<void> {
  const basePath = process.cwd();
  const indexService = new IndexService(basePath);

  try {
    // Check if already initialized
    const status = await indexService.status();

    if (status.initialized && !options.force) {
      logError('Semantic index already initialized. Use --force to rebuild.');
      process.exit(1);
    }

    console.log('');
    console.log(bold('Initializing semantic index...'));
    console.log('');

    // Rebuild index (handles both init and reinit)
    const result = await indexService.rebuild({
      verbose: options.verbose,
      onProgress: options.verbose
        ? (current, total) => {
            process.stdout.write(`\rIndexing: ${current}/${total} decisions`);
          }
        : undefined,
    });

    if (options.verbose) {
      console.log(''); // New line after progress
    }

    if (result.success) {
      console.log(`✓ Index created at .kuzu/`);
      console.log(`✓ Indexed ${result.indexed} decision records`);

      if (result.failed > 0) {
        console.log(`⚠ Failed to index ${result.failed} records`);
      }

      console.log(`✓ Ready for search`);

      if (options.verbose) {
        console.log(`  Duration: ${(result.duration / 1000).toFixed(1)}s`);
      }
    } else {
      logError('Failed to initialize index.');
      process.exit(1);
    }

    console.log('');
  } finally {
    // Close the database connection to prevent segfault on exit
    await indexService.close();
  }
}

/**
 * Register the index init command
 */
export function registerIndexInitCommand(indexCommand: Command): void {
  indexCommand
    .command('init')
    .description('Initialize the semantic index')
    .option('-f, --force', 'Force rebuild if already initialized')
    .option('-v, --verbose', 'Show detailed progress')
    .action(async (options: IndexInitOptions) => {
      try {
        await executeIndexInit(options);
      } catch (err) {
        logError(err instanceof Error ? err.message : 'Initialization failed');
        process.exit(1);
      }
    });
}
