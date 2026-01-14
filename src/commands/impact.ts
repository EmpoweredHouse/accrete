/**
 * T031-T034: Impact analysis command implementation
 *
 * Shows all decisions that depend on or reference the specified decision.
 */

import type { Command } from 'commander';
import type { DecisionType } from '../models/decision.js';
import { VALID_DECISION_TYPES } from '../models/decision.js';
import { SearchService } from '../services/search/search-service.js';
import { IndexService } from '../services/index/index-service.js';
import type { ImpactResult } from '../services/graph/kuzu-queries.js';
import { logError, logInfo, bold } from '../utils/errors.js';

interface ImpactCommandOptions {
  depth?: string;
  type?: string[];
  verbose?: boolean;
  json?: boolean;
}

/**
 * T032: Format impact results as table (default output)
 */
function formatTableOutput(
  decisionId: string,
  results: ImpactResult[],
): void {
  console.log('');
  console.log(bold(`Impact Analysis: ${decisionId}`));
  console.log('');

  if (results.length === 0) {
    logInfo(`No decisions reference or depend on ${decisionId}`);
    console.log('');
    return;
  }

  console.log(`Decisions referencing ${decisionId}:`);

  // Group by relationship type
  const byType = new Map<string, ImpactResult[]>();
  for (const result of results) {
    const existing = byType.get(result.relationship) || [];
    existing.push(result);
    byType.set(result.relationship, existing);
  }

  // Display each group
  for (const [, groupResults] of byType) {
    for (const result of groupResults) {
      const { decision, relationship } = result;
      const relLower = relationship.toLowerCase().replace('_', ' ');
      const status = decision.status || 'unknown';
      console.log(
        `  ${decision.id.padEnd(10)} "${decision.title}"${' '.repeat(Math.max(0, 35 - decision.title.length))} ${relLower.padEnd(12)} ${status}`,
      );
    }
  }

  console.log('');
  console.log(`Total: ${results.length} decision${results.length === 1 ? '' : 's'} depend${results.length === 1 ? 's' : ''} on ${decisionId}`);
  console.log('');
}

/**
 * T033: Format impact results with verbose output
 */
function formatVerboseOutput(
  decisionId: string,
  results: ImpactResult[],
): void {
  console.log('');
  console.log(bold(`Impact Analysis: ${decisionId}`));
  console.log('');

  if (results.length === 0) {
    logInfo(`No decisions reference or depend on ${decisionId}`);
    console.log('');
    return;
  }

  // Group by depth
  const direct = results.filter(r => r.depth === 1);
  const indirect = results.filter(r => r.depth > 1);

  // Group by relationship type
  const references = results.filter(r => r.relationship === 'REFERENCES');
  const relates = results.filter(r => r.relationship === 'RELATES_TO');
  const enables = results.filter(r => r.relationship === 'ENABLES');
  const supersedes = results.filter(r => r.relationship === 'SUPERSEDES');

  if (references.length > 0) {
    console.log('Direct References (depth 1):');
    for (const result of references.filter(r => r.depth === 1)) {
      console.log(`  ${result.decision.id} -[REFERENCES]-> ${decisionId}`);
      console.log(`    Title: ${result.decision.title}`);
    }
    console.log('');
  }

  if (indirect.length > 0 && references.some(r => r.depth > 1)) {
    console.log('Indirect References (depth 2+):');
    for (const result of references.filter(r => r.depth > 1)) {
      console.log(`  ${result.decision.id} -[REFERENCES]-> ... -> ${decisionId}`);
      console.log(`    Path length: ${result.depth}`);
    }
    console.log('');
  }

  if (relates.length > 0) {
    console.log('Related Decisions:');
    for (const result of relates) {
      console.log(`  ${result.decision.id} -[RELATES_TO]-> ${decisionId}`);
    }
    console.log('');
  }

  if (enables.length > 0) {
    console.log('Enabled Decisions:');
    for (const result of enables) {
      console.log(`  ${result.decision.id} <-[ENABLES]- ${decisionId}`);
    }
    console.log('');
  }

  if (supersedes.length > 0) {
    console.log('Superseding Decisions:');
    for (const result of supersedes) {
      console.log(`  ${result.decision.id} -[SUPERSEDES]-> ${decisionId}`);
    }
    console.log('');
  }

  console.log('Summary:');
  console.log(`  Direct: ${direct.length} | Indirect: ${indirect.length} | Total: ${results.length}`);
  console.log('');
}

/**
 * T034: Format impact results as JSON
 */
function formatJsonOutput(
  decisionId: string,
  results: ImpactResult[],
): void {
  // Get target decision info from first result if available
  // Or just use the ID if no results
  const direct = results.filter(r => r.depth === 1);
  const indirect = results.filter(r => r.depth > 1);
  const related = results.filter(r => r.relationship === 'RELATES_TO');

  const output = {
    target: {
      id: decisionId,
    },
    impact: {
      direct: direct.map(r => ({
        id: r.decision.id,
        title: r.decision.title,
        type: r.decision.type,
        status: r.decision.status,
        relationship: r.relationship,
        depth: r.depth,
      })),
      indirect: indirect.map(r => ({
        id: r.decision.id,
        title: r.decision.title,
        type: r.decision.type,
        status: r.decision.status,
        relationship: r.relationship,
        depth: r.depth,
        path: r.path,
      })),
      related: related.map(r => ({
        id: r.decision.id,
        title: r.decision.title,
        type: r.decision.type,
        status: r.decision.status,
        relationship: r.relationship,
      })),
    },
    summary: {
      direct: direct.length,
      indirect: indirect.length,
      related: related.length,
      total: results.length,
    },
  };

  console.log(JSON.stringify(output, null, 2));
}

/**
 * T031: Execute impact analysis
 */
async function executeImpact(
  decisionId: string,
  options: ImpactCommandOptions,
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

    // Parse depth option
    const depth = options.depth ? parseInt(options.depth, 10) : 3;
    if (isNaN(depth) || depth < 1) {
      if (options.json) {
        console.log(JSON.stringify({ error: 'Invalid depth value' }));
      } else {
        logError('Depth must be a positive integer.');
      }
      process.exit(2);
    }

    // Execute impact query
    const searchService = new SearchService(indexService);
    let results = await searchService.getImpactedDecisions(decisionId, depth);

    // Filter by type if specified
    if (options.type && options.type.length > 0) {
      const validTypes = options.type.filter((t): t is DecisionType =>
        VALID_DECISION_TYPES.includes(t as DecisionType),
      );
      if (validTypes.length > 0) {
        results = results.filter(r => validTypes.includes(r.decision.type as DecisionType));
      }
    }

    // Output based on format
    if (options.json) {
      formatJsonOutput(decisionId, results);
    } else if (options.verbose) {
      formatVerboseOutput(decisionId, results);
    } else {
      formatTableOutput(decisionId, results);
    }
  } finally {
    // Close the database connection to prevent segfault on exit
    await indexService.close();
  }
}

/**
 * T035: Register the impact command with Commander
 */
export function registerImpactCommand(program: Command): void {
  program
    .command('impact')
    .description('Show all decisions that depend on or reference the specified decision')
    .argument('<decision-id>', 'Decision ID (e.g., ADR-001, PDR-002)')
    .option(
      '-d, --depth <n>',
      'Maximum relationship hops to traverse',
      '3',
    )
    .option(
      '-t, --type <type...>',
      'Filter by decision type (adr, pdr, sdr)',
    )
    .option(
      '-v, --verbose',
      'Show relationship paths and details',
    )
    .option(
      '--json',
      'Output as JSON',
    )
    .action(async (decisionId: string, options: ImpactCommandOptions) => {
      try {
        await executeImpact(decisionId, options);

      } catch (err) {
        if (options.json) {
          console.log(JSON.stringify({ error: err instanceof Error ? err.message : 'Impact analysis failed' }));
        } else {
          logError(err instanceof Error ? err.message : 'Impact analysis failed');
        }
        process.exit(1);
      }
    });
}
