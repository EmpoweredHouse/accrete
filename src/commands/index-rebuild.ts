/**
 * T040: Index rebuild command implementation
 *
 * Rebuild the entire semantic index from scratch.
 */

import type { Command } from 'commander';
import { IndexService } from '../services/index/index-service.js';
import { logError, bold } from '../utils/errors.js';

interface IndexRebuildOptions {
  verbose?: boolean;
}

/**
 * Execute index rebuild
 */
async function executeIndexRebuild(options: IndexRebuildOptions): Promise<void> {
  const basePath = process.cwd();
  const indexService = new IndexService(basePath);

  try {
    // Check if initialized
    const status = await indexService.status();

    if (!status.initialized) {
      logError('Semantic index not initialized. Run "accrete index init" first.');
      process.exit(1);
    }

    console.log('');
    console.log(bold('Rebuilding semantic index...'));
    console.log('');

    // Rebuild index
    const result = await indexService.rebuild({
      verbose: options.verbose,
      onProgress: (current, total) => {
        const width = 30;
        const progress = Math.round((current / total) * width);
        const bar = '='.repeat(progress) + ' '.repeat(width - progress);
        process.stdout.write(`\r[${bar}] ${current}/${total} decisions`);
      },
    });

    console.log(''); // New line after progress bar

    if (result.success) {
      console.log('');
      console.log(
        `✓ Indexed: ${result.indexed} | Failed: ${result.failed} | Duration: ${(result.duration / 1000).toFixed(1)}s`,
      );

      if (result.failed > 0) {
        process.exit(2); // Partial failure
      }
    } else {
      logError('Rebuild failed.');
      process.exit(1);
    }

    console.log('');
  } finally {
    // Close the database connection to prevent segfault on exit
    await indexService.close();
  }
}

/**
 * Register the index rebuild command
 */
export function registerIndexRebuildCommand(indexCommand: Command): void {
  indexCommand
    .command('rebuild')
    .description('Rebuild the entire semantic index from scratch')
    .option('-v, --verbose', 'Show detailed progress')
    .action(async (options: IndexRebuildOptions) => {
      try {
        await executeIndexRebuild(options);
      } catch (err) {
        logError(err instanceof Error ? err.message : 'Rebuild failed');
        process.exit(1);
      }
    });
}
