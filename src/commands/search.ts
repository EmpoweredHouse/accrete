/**
 * T029: Search command implementation
 *
 * Semantic search across decision records using natural language queries.
 */

import type { Command } from 'commander';
import type { DecisionType } from '../models/decision.js';
import { VALID_DECISION_TYPES } from '../models/decision.js';
import type { SearchOptions } from '../models/search-result.js';
import { SearchService } from '../services/search/search-service.js';
import { IndexService } from '../services/index/index-service.js';
import { logError, logInfo, bold } from '../utils/errors.js';

interface SearchCommandOptions {
  type?: string[];
  threshold?: string;
  limit?: string;
  verbose?: boolean;
  relatedTo?: string;
}

/**
 * Format similarity score as percentage
 */
function formatScore(score: number): string {
  return `${Math.round(score * 100)}%`;
}

/**
 * Execute semantic search
 */
async function executeSearch(
  query: string,
  options: SearchCommandOptions,
): Promise<void> {
  const startTime = Date.now();
  const basePath = process.cwd();

  // T052: Handle empty or very short queries
  if (!query || query.trim().length < 2) {
    console.log('');
    logInfo('Please provide a search query (at least 2 characters).');
    console.log('');
    console.log('Examples:');
    console.log('  accrete search "authentication approach"');
    console.log('  accrete search "database selection"');
    console.log('  accrete search "API versioning"');
    console.log('');
    process.exit(2);
  }

  // Check if index is initialized
  const indexService = new IndexService(basePath);
  const status = await indexService.status();

  if (!status.initialized) {
    logError('Semantic index not initialized. Run "accrete index init" first.');
    process.exit(1);
  }

  // Parse options
  const searchOptions: SearchOptions = {
    threshold: options.threshold ? parseFloat(options.threshold) : 0.7,
    limit: options.limit ? parseInt(options.limit, 10) : 10,
    types: options.type?.filter((t): t is DecisionType =>
      VALID_DECISION_TYPES.includes(t as DecisionType),
    ),
  };

  // Validate threshold
  if (
    searchOptions.threshold !== undefined &&
    (searchOptions.threshold < 0 || searchOptions.threshold > 1)
  ) {
    logError('Threshold must be between 0 and 1.');
    process.exit(2);
  }

  // Execute search
  const searchService = new SearchService(indexService);
  let results;

  if (options.relatedTo) {
    // Search for content related to a file
    const fs = await import('fs/promises');
    try {
      const content = await fs.readFile(options.relatedTo, 'utf-8');
      results = await searchService.findRelated(content, searchOptions);
    } catch {
      logError(`Could not read file: ${options.relatedTo}`);
      process.exit(2);
    }
  } else {
    results = await searchService.search(query, searchOptions);
  }

  const duration = Date.now() - startTime;

  // Display results
  if (results.length === 0) {
    console.log('');
    logInfo('No relevant decisions found.');

    if (options.verbose) {
      console.log('');
      console.log(`Query: "${query}"`);
      console.log(`Threshold: ${searchOptions.threshold}`);
      console.log(`Duration: ${duration}ms`);
    }

    console.log('');
    return;
  }

  console.log('');
  console.log(bold(`Found ${results.length} relevant decision${results.length === 1 ? '' : 's'}:`));
  console.log('');

  // Display each result
  results.forEach((result, index) => {
    const scoreStr = options.verbose ? ` (${formatScore(result.score)})` : '';
    console.log(`${index + 1}. ${bold(result.id)}: ${result.title}${scoreStr}`);
    console.log(`   ${result.path}`);

    if (options.verbose && result.excerpt) {
      console.log(`   ${result.excerpt}`);
    }

    console.log('');
  });

  // Verbose stats
  if (options.verbose) {
    console.log('---');
    console.log(`Query: "${query}"`);
    console.log(`Threshold: ${searchOptions.threshold}`);
    console.log(`Duration: ${duration}ms`);
    console.log('');
  }
}

/**
 * Register the search command with Commander
 */
export function registerSearchCommand(program: Command): void {
  program
    .command('search')
    .description('Search decision records using natural language')
    .argument('<query>', 'Natural language search query')
    .option(
      '-t, --type <type...>',
      'Filter by decision type (adr, pdr, sdr)',
    )
    .option(
      '--threshold <n>',
      'Similarity threshold (0.0 to 1.0)',
      '0.3',
    )
    .option(
      '-l, --limit <n>',
      'Maximum number of results',
      '10',
    )
    .option(
      '-v, --verbose',
      'Show similarity scores and detailed output',
    )
    .option(
      '--related-to <file>',
      'Find decisions related to a file\'s content',
    )
    .action(async (query: string, options: SearchCommandOptions) => {
      try {
        await executeSearch(query, options);
      } catch (err) {
        logError(err instanceof Error ? err.message : 'Search failed');
        process.exit(1);
      }
    });
}
