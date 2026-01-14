/**
 * T041: Index status command implementation
 *
 * Display the current state of the semantic index.
 */

import type { Command } from 'commander';
import { IndexService } from '../services/index/index-service.js';
import { logError, bold } from '../utils/errors.js';

/**
 * Execute index status
 */
async function executeIndexStatus(): Promise<void> {
  const basePath = process.cwd();
  const indexService = new IndexService(basePath);

  try {
    const status = await indexService.status();

    console.log('');
    console.log(bold('Semantic Index Status'));
    console.log('─'.repeat(25));

    console.log(`Initialized:    ${status.initialized ? 'Yes' : 'No'}`);
    console.log(`Documents:      ${status.documentCount}`);
    console.log(`Last Sync:      ${status.lastSync || 'Never'}`);
    console.log(`Embedding Model: ${status.embeddingModel}`);
    console.log(`Health:         ${status.healthy ? 'Healthy' : 'Unhealthy'}`);

    console.log('');

    if (!status.initialized) {
      console.log('Run "accrete index init" to initialize the semantic index.');
      console.log('');
    }
  } finally {
    // Close the database connection to prevent segfault on exit
    await indexService.close();
  }
}

/**
 * Register the index status command
 */
export function registerIndexStatusCommand(indexCommand: Command): void {
  indexCommand
    .command('status')
    .description('Show semantic index status')
    .action(async () => {
      try {
        await executeIndexStatus();
      } catch (err) {
        logError(err instanceof Error ? err.message : 'Status check failed');
        process.exit(1);
      }
    });
}
