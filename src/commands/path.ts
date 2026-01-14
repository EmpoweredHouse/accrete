/**
 * T056-T058: Path command implementation
 *
 * Find the connection path between two decisions.
 */

import type { Command } from 'commander';
import { SearchService } from '../services/search/search-service.js';
import { IndexService } from '../services/index/index-service.js';
import type { RelationshipResult } from '../models/relationship.js';
import { logError, logInfo, bold } from '../utils/errors.js';

interface PathCommandOptions {
  all?: boolean;
  maxDepth?: string;
  json?: boolean;
}

/**
 * T057: Format path as tree view
 */
function formatPathOutput(
  fromId: string,
  toId: string,
  path: RelationshipResult[],
): void {
  console.log('');
  console.log(bold(`Path: ${fromId} → ${toId}`));
  console.log('');

  if (path.length === 0) {
    logInfo(`No path found between ${fromId} and ${toId}`);
    console.log('');
    return;
  }

  // Display path
  console.log(`${path[0].from}`);
  for (const edge of path) {
    const relLabel = edge.type.toLowerCase().replace('_', ' ');
    console.log(`  └─[${relLabel}]→ ${edge.to}`);
  }

  console.log('');
  console.log(`Path length: ${path.length} hop${path.length === 1 ? '' : 's'}`);
  console.log('');
}

/**
 * Format multiple paths
 */
function formatAllPathsOutput(
  fromId: string,
  toId: string,
  paths: RelationshipResult[][],
): void {
  console.log('');
  console.log(bold(`All Paths: ${fromId} → ${toId}`));
  console.log('');

  if (paths.length === 0) {
    logInfo(`No paths found between ${fromId} and ${toId}`);
    console.log('');
    return;
  }

  paths.forEach((path, index) => {
    console.log(`Path ${index + 1} (${path.length} hop${path.length === 1 ? '' : 's'}):`);
    console.log(`  ${path[0].from}`);
    for (const edge of path) {
      const relLabel = edge.type.toLowerCase().replace('_', ' ');
      console.log(`    └─[${relLabel}]→ ${edge.to}`);
    }
    console.log('');
  });

  console.log(`Found ${paths.length} path${paths.length === 1 ? '' : 's'}`);
  console.log('');
}

/**
 * T058: Format path as JSON
 */
function formatJsonOutput(
  fromId: string,
  toId: string,
  paths: RelationshipResult[][],
): void {
  const output = {
    from: fromId,
    to: toId,
    paths: paths.map((path, index) => ({
      index: index + 1,
      length: path.length,
      edges: path.map(edge => ({
        from: edge.from,
        relationship: edge.type,
        to: edge.to,
      })),
    })),
    summary: {
      pathCount: paths.length,
      shortestPath: paths.length > 0 ? paths[0].length : null,
    },
  };

  console.log(JSON.stringify(output, null, 2));
}

/**
 * T056: Execute path finding
 */
async function executePath(
  fromId: string,
  toId: string,
  options: PathCommandOptions,
): Promise<void> {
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
      process.exit(2);
    }

    // Parse max depth
    const maxDepth = options.maxDepth ? parseInt(options.maxDepth, 10) : 5;
    if (isNaN(maxDepth) || maxDepth < 1) {
      if (options.json) {
        console.log(JSON.stringify({ error: 'Invalid max-depth value' }));
      } else {
        logError('max-depth must be a positive integer.');
      }
      process.exit(1);
    }

    const searchService = new SearchService(indexService);

    if (options.all) {
      // Find all paths
      const paths = await searchService.findAllPaths(fromId, toId, maxDepth);

      if (options.json) {
        formatJsonOutput(fromId, toId, paths);
      } else {
        formatAllPathsOutput(fromId, toId, paths);
      }
    } else {
      // Find shortest path
      const path = await searchService.findPath(fromId, toId);

      if (options.json) {
        formatJsonOutput(fromId, toId, path ? [path] : []);
      } else {
        formatPathOutput(fromId, toId, path || []);
      }
    }
  } finally {
    // Close the database connection to prevent segfault on exit
    await indexService.close();
  }
}

/**
 * T059: Register the path command with Commander
 */
export function registerPathCommand(program: Command): void {
  program
    .command('path')
    .description('Find the connection path between two decisions')
    .argument('<from-id>', 'Starting decision ID (e.g., ADR-001)')
    .argument('<to-id>', 'Target decision ID (e.g., ADR-005)')
    .option(
      '-a, --all',
      'Show all paths (not just shortest)',
    )
    .option(
      '--max-depth <n>',
      'Maximum path depth to search',
      '5',
    )
    .option(
      '--json',
      'Output as JSON',
    )
    .action(async (fromId: string, toId: string, options: PathCommandOptions) => {
      try {
        await executePath(fromId, toId, options);
        // Explicitly exit to prevent segfault from native bindings during GC
        process.exit(0);
      } catch (err) {
        if (options.json) {
          console.log(JSON.stringify({ error: err instanceof Error ? err.message : 'Path finding failed' }));
        } else {
          logError(err instanceof Error ? err.message : 'Path finding failed');
        }
        process.exit(1);
      }
    });
}
