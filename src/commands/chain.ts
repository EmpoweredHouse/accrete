/**
 * T041-T043: Chain command implementation
 *
 * Shows the decision chain that led to or from a decision.
 */

import type { Command } from 'commander';
import { SearchService } from '../services/search/search-service.js';
import { IndexService } from '../services/index/index-service.js';
import type { ChainResult } from '../services/graph/kuzu-queries.js';
import { logError, logInfo, bold } from '../utils/errors.js';

interface ChainCommandOptions {
  direction?: 'ancestors' | 'descendants';
  verbose?: boolean;
  json?: boolean;
}

/**
 * T042: Format chain results as tree (default output)
 */
function formatTreeOutput(
  decisionId: string,
  results: ChainResult[],
  direction: 'ancestors' | 'descendants',
): void {
  console.log('');

  if (results.length === 0) {
    logInfo(`No ${direction === 'ancestors' ? 'enabling chain' : 'enabled decisions'} found for ${decisionId}`);
    console.log('');
    return;
  }

  const dirLabel = direction === 'ancestors' ? '' : ' (descendants)';
  console.log(bold(`Decision Chain: ${decisionId}${dirLabel}`));
  console.log('');

  if (direction === 'ancestors') {
    // For ancestors, display root first (highest depth), then work down to target
    const sorted = [...results].sort((a, b) => b.depth - a.depth);

    for (let i = 0; i < sorted.length; i++) {
      const result = sorted[i];
      const indent = '  '.repeat(i);
      const connector = i > 0 ? '└─ ' : '';
      console.log(`${indent}${connector}${result.decision.id}  "${result.decision.title}"`);
    }

    // Show target at the end
    const targetIndent = '  '.repeat(sorted.length);
    console.log(`${targetIndent}└─ ${decisionId}  ← (target)`);

    console.log('');
    console.log(`Chain depth: ${results.length + 1} decisions`);
  } else {
    // For descendants, display target first, then children
    console.log(`${decisionId}  ← (target)`);

    // Group by depth for tree display
    const byDepth = new Map<number, ChainResult[]>();
    for (const result of results) {
      const existing = byDepth.get(result.depth) || [];
      existing.push(result);
      byDepth.set(result.depth, existing);
    }

    // Display each level
    const depths = [...byDepth.keys()].sort((a, b) => a - b);
    for (const depth of depths) {
      const levelResults = byDepth.get(depth) || [];
      for (let i = 0; i < levelResults.length; i++) {
        const result = levelResults[i];
        const indent = '  '.repeat(depth);
        const isLast = i === levelResults.length - 1;
        const connector = isLast ? '└─ ' : '├─ ';
        console.log(`${indent}${connector}${result.decision.id}  "${result.decision.title}"`);
      }
    }

    console.log('');
    console.log(`Enables: ${results.length} decision${results.length === 1 ? '' : 's'} downstream`);
  }

  console.log('');
}

/**
 * T042: Format chain results with verbose output
 */
function formatVerboseOutput(
  decisionId: string,
  results: ChainResult[],
  direction: 'ancestors' | 'descendants',
): void {
  console.log('');

  if (results.length === 0) {
    logInfo(`No ${direction === 'ancestors' ? 'enabling chain' : 'enabled decisions'} found for ${decisionId}`);
    console.log('');
    return;
  }

  const dirLabel = direction === 'ancestors' ? '' : ' (descendants)';
  console.log(bold(`Decision Chain: ${decisionId}${dirLabel}`));
  console.log('');

  // Sort appropriately
  const sorted = direction === 'ancestors'
    ? [...results].sort((a, b) => b.depth - a.depth)
    : [...results].sort((a, b) => a.depth - b.depth);

  for (const result of sorted) {
    const { decision } = result;
    console.log(`${decision.id}: ${decision.title}`);
    console.log(`  Type: ${decision.type}`);
    console.log(`  Status: ${decision.status || 'unknown'}`);
    console.log(`  Depth: ${result.depth}`);
    if (decision.date) {
      console.log(`  Date: ${decision.date}`);
    }
    console.log('');
  }

  // Summary by type
  const typeCounts = new Map<string, number>();
  for (const result of results) {
    const type = result.decision.type || 'unknown';
    typeCounts.set(type, (typeCounts.get(type) || 0) + 1);
  }

  console.log('Summary:');
  console.log(`  Total: ${results.length} decisions`);
  for (const [type, count] of typeCounts) {
    console.log(`  ${type.toUpperCase()}: ${count}`);
  }
  console.log('');
}

/**
 * T043: Format chain results as JSON
 */
function formatJsonOutput(
  decisionId: string,
  results: ChainResult[],
  direction: 'ancestors' | 'descendants',
): void {
  // Count by type
  const typeCounts: Record<string, number> = {};
  for (const result of results) {
    const type = result.decision.type || 'unknown';
    typeCounts[type] = (typeCounts[type] || 0) + 1;
  }

  // Sort for consistent output
  const sorted = direction === 'ancestors'
    ? [...results].sort((a, b) => b.depth - a.depth)
    : [...results].sort((a, b) => a.depth - b.depth);

  const output = {
    target: {
      id: decisionId,
    },
    direction,
    chain: sorted.map((r, index) => ({
      id: r.decision.id,
      title: r.decision.title,
      type: r.decision.type,
      status: r.decision.status,
      depth: r.depth,
      // For ancestors, show what enabled each one (previous in sorted order)
      ...(direction === 'ancestors' && index > 0
        ? { enabledBy: sorted[index - 1].decision.id }
        : {}),
    })),
    summary: {
      depth: results.length,
      types: typeCounts,
    },
  };

  console.log(JSON.stringify(output, null, 2));
}

/**
 * T041: Execute chain analysis
 */
async function executeChain(
  decisionId: string,
  options: ChainCommandOptions,
): Promise<void> {
  const basePath = process.cwd();
  const direction = options.direction || 'ancestors';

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

    // Execute chain query
    const searchService = new SearchService(indexService);
    let results: ChainResult[];

    if (direction === 'ancestors') {
      results = await searchService.getEnablingChain(decisionId);
    } else {
      results = await searchService.getDescendantChain(decisionId);
    }

    // Output based on format
    if (options.json) {
      formatJsonOutput(decisionId, results, direction);
    } else if (options.verbose) {
      formatVerboseOutput(decisionId, results, direction);
    } else {
      formatTreeOutput(decisionId, results, direction);
    }
  } finally {
    // Close the database connection to prevent segfault on exit
    await indexService.close();
  }
}

/**
 * T044: Register the chain command with Commander
 */
export function registerChainCommand(program: Command): void {
  program
    .command('chain')
    .description('Show the decision chain that led to this decision')
    .argument('<decision-id>', 'Decision ID (e.g., ADR-001, PDR-002)')
    .option(
      '--direction <dir>',
      'Direction: "ancestors" (what led here) or "descendants" (what this enables)',
      'ancestors',
    )
    .option(
      '-v, --verbose',
      'Show full decision details',
    )
    .option(
      '--json',
      'Output as JSON',
    )
    .action(async (decisionId: string, options: ChainCommandOptions) => {
      try {
        // Validate direction
        if (options.direction && !['ancestors', 'descendants'].includes(options.direction)) {
          logError('Direction must be "ancestors" or "descendants"');
          process.exit(2);
        }
        await executeChain(decisionId, options);
        // Explicitly exit to prevent segfault from native bindings during GC
        process.exit(0);
      } catch (err) {
        if (options.json) {
          console.log(JSON.stringify({ error: err instanceof Error ? err.message : 'Chain analysis failed' }));
        } else {
          logError(err instanceof Error ? err.message : 'Chain analysis failed');
        }
        process.exit(1);
      }
    });
}
