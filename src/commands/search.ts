/**
 * T029, T048-T051: Search command implementation
 *
 * Semantic search across decision records using natural language queries.
 * Enhanced with graph relationship context via --with-references flag.
 */

import type { Command } from 'commander';
import type { DecisionType } from '../models/decision.js';
import { VALID_DECISION_TYPES } from '../models/decision.js';
import type { SearchOptions } from '../models/search-result.js';
import { SearchService } from '../services/search/search-service.js';
import { IndexService } from '../services/index/index-service.js';
import type { SearchResultWithRelationships } from '../services/graph/kuzu-queries.js';
import { KuzuService } from '../services/graph/kuzu-service.js';
import { LocalEmbedder } from '../services/embedding/local-embedder.js';
import { logError, logInfo, bold } from '../utils/errors.js';

interface SearchCommandOptions {
  type?: string[];
  threshold?: string;
  limit?: string;
  verbose?: boolean;
  relatedTo?: string;
  withReferences?: boolean;
  depth?: string;
  json?: boolean;
}

/**
 * Deterministic cleanup for short-lived CLI search execution.
 * Prevents native resources from surviving until process teardown.
 */
async function cleanupSearchResources(basePath: string, indexService: IndexService): Promise<void> {
  await indexService.close();
  await KuzuService.shutdown(basePath);
  await LocalEmbedder.shutdown();
}

/**
 * Format similarity score as percentage
 */
function formatScore(score: number): string {
  return `${Math.round(score * 100)}%`;
}

/**
 * T050: Format relationship display for a result
 */
function formatRelationships(
  relationships: SearchResultWithRelationships['relationships'],
): void {
  const lines: string[] = [];

  if (relationships.references.length > 0) {
    lines.push(`   ├─ references: ${relationships.references.join(', ')}`);
  }
  if (relationships.referencedBy.length > 0) {
    lines.push(`   ├─ referenced by: ${relationships.referencedBy.join(', ')}`);
  }
  if (relationships.relatedTo.length > 0) {
    lines.push(`   ├─ related to: ${relationships.relatedTo.join(', ')}`);
  }
  if (relationships.enables.length > 0) {
    lines.push(`   ├─ enables: ${relationships.enables.join(', ')}`);
  }
  if (relationships.enabledBy.length > 0) {
    lines.push(`   ├─ enabled by: ${relationships.enabledBy.join(', ')}`);
  }
  if (relationships.supersedes.length > 0) {
    lines.push(`   ├─ supersedes: ${relationships.supersedes.join(', ')}`);
  }
  if (relationships.supersededBy.length > 0) {
    lines.push(`   ├─ superseded by: ${relationships.supersededBy.join(', ')}`);
  }

  // Change last item connector
  if (lines.length > 0) {
    lines[lines.length - 1] = lines[lines.length - 1].replace('├─', '└─');
  }

  for (const line of lines) {
    console.log(line);
  }
}

/**
 * T051: Format JSON output with relationships
 */
function formatJsonOutput(
  query: string,
  results: SearchResultWithRelationships[],
  duration: number,
): void {
  // Count total related decisions
  let relatedCount = 0;
  for (const result of results) {
    const rels = result.relationships;
    relatedCount += rels.references.length + rels.referencedBy.length +
      rels.relatedTo.length + rels.enables.length + rels.enabledBy.length +
      rels.supersedes.length + rels.supersededBy.length;
  }

  const output = {
    query,
    results: results.map(r => ({
      id: r.decision.id,
      title: r.decision.title,
      type: r.decision.type,
      status: r.decision.status,
      score: Math.round(r.score * 100) / 100,
      relationships: r.relationships,
    })),
    summary: {
      total: results.length,
      relatedDecisions: relatedCount,
      queryTime: `${duration}ms`,
    },
  };

  console.log(JSON.stringify(output, null, 2));
}

/**
 * Execute semantic search with relationships
 */
async function executeSearchWithRelationships(
  query: string,
  options: SearchCommandOptions,
): Promise<void> {
  const startTime = Date.now();
  const basePath = process.cwd();

  // Check if index is initialized
  const indexService = new IndexService(basePath);

  try {
    const status = await indexService.status();

    if (!status.initialized) {
      if (options.json) {
        console.log(JSON.stringify({ error: 'Index not initialized' }));
      } else {
        logError('Semantic index not initialized. Run "accrete index init" first.');
      }
      process.exitCode = 2;
      return;
    }

    // Parse options
    const limit = options.limit ? parseInt(options.limit, 10) : 5;
    const threshold = options.threshold ? parseFloat(options.threshold) : 0.7;

    // Validate threshold
    if (threshold < 0 || threshold > 1) {
      if (options.json) {
        console.log(JSON.stringify({ error: 'Threshold must be between 0 and 1' }));
      } else {
        logError('Threshold must be between 0 and 1.');
      }
      process.exitCode = 1;
      return;
    }

    // Execute search with relationships
    const searchService = new SearchService(indexService);
    let results = await searchService.searchWithRelationships(query, limit * 2, threshold);

    // Filter by type if specified
    if (options.type && options.type.length > 0) {
      const validTypes = options.type.filter((t): t is DecisionType =>
        VALID_DECISION_TYPES.includes(t as DecisionType),
      );
      if (validTypes.length > 0) {
        results = results.filter(r => validTypes.includes(r.decision.type as DecisionType));
      }
    }

    // Limit results
    results = results.slice(0, limit);

    const duration = Date.now() - startTime;

    // JSON output
    if (options.json) {
      formatJsonOutput(query, results, duration);
      return;
    }

    // Display results
    if (results.length === 0) {
      console.log('');
      logInfo('No relevant decisions found.');
      console.log('');
      return;
    }

    console.log('');
    console.log(bold(`Search results for: "${query}" (with relationships)`));
    console.log('');

    // Count total related
    let relatedCount = 0;
    for (const result of results) {
      const rels = result.relationships;
      relatedCount += rels.references.length + rels.referencedBy.length +
        rels.relatedTo.length + rels.enables.length + rels.enabledBy.length +
        rels.supersedes.length + rels.supersededBy.length;
    }

    // Display each result
    results.forEach((result, index) => {
      const scoreStr = ` (${formatScore(result.score)})`;
      console.log(`${index + 1}. ${bold(result.decision.id)} "${result.decision.title}"${scoreStr}`);

      // Show relationships
      formatRelationships(result.relationships);

      console.log('');
    });

    console.log(`Found ${results.length} decision${results.length === 1 ? '' : 's'} matching query`);
    if (relatedCount > 0) {
      console.log(`(${relatedCount} related decision${relatedCount === 1 ? '' : 's'})`);
    }
    console.log('');
  } finally {
    await cleanupSearchResources(basePath, indexService);
  }
}

/**
 * Execute semantic search (original)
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
    process.exitCode = 2;
    return;
  }

  // Check if index is initialized
  const indexService = new IndexService(basePath);

  try {
    const status = await indexService.status();

    if (!status.initialized) {
      logError('Semantic index not initialized. Run "accrete index init" first.');
      process.exitCode = 1;
      return;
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
      process.exitCode = 2;
      return;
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
        process.exitCode = 2;
        return;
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
  } finally {
    await cleanupSearchResources(basePath, indexService);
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
    .option(
      '-r, --with-references',
      'Include related decisions in results',
    )
    .option(
      '-d, --depth <n>',
      'Relationship traversal depth (requires --with-references)',
      '1',
    )
    .option(
      '--json',
      'Output as JSON',
    )
    .action(async (query: string, options: SearchCommandOptions) => {
      try {
        // Use relationship-enhanced search if --with-references is set
        if (options.withReferences) {
          await executeSearchWithRelationships(query, options);
        } else {
          await executeSearch(query, options);
        }
      } catch (err) {
        if (options.json) {
          console.log(JSON.stringify({ error: err instanceof Error ? err.message : 'Search failed' }));
        } else {
          logError(err instanceof Error ? err.message : 'Search failed');
        }
        process.exitCode = 1;
      }
    });
}
