/**
 * T038-T040: Status command implementation
 *
 * Displays the current state of Accrete in the repository:
 * - Whether initialized
 * - Project name and version
 * - Decision counts by type
 */

import type { Command } from 'commander';
import type { DecisionType } from '../models/decision.js';
import { DECISION_TYPE_INFO, VALID_DECISION_TYPES } from '../models/decision.js';
import * as config from '../services/config.js';
import { getDecisionCount } from '../services/numbering.js';
import {
  logError,
  logInfo,
  bold,
  notInitializedError,
} from '../utils/errors.js';

interface DecisionCounts {
  adr: number;
  pdr: number;
  sdr: number;
  total: number;
}

/**
 * Get counts for all decision types
 */
async function getDecisionCounts(basePath: string): Promise<DecisionCounts> {
  const counts: DecisionCounts = {
    adr: 0,
    pdr: 0,
    sdr: 0,
    total: 0,
  };

  for (const type of VALID_DECISION_TYPES as DecisionType[]) {
    const count = await getDecisionCount(type, basePath);
    counts[type] = count;
    counts.total += count;
  }

  return counts;
}

/**
 * Format a count with proper pluralization
 */
function formatCount(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`;
}

/**
 * Display the status of Accrete
 */
async function displayStatus(basePath: string): Promise<void> {
  // Check if initialized
  const isInit = await config.isInitialized(basePath);

  if (!isInit) {
    console.log(notInitializedError());
    process.exit(1);
  }

  // Load config
  const projectConfig = await config.readConfig(basePath);
  if (!projectConfig) {
    logError('Could not read configuration file.');
    process.exit(1);
  }

  // Get decision counts
  const counts = await getDecisionCounts(basePath);

  // Display header
  console.log('');
  console.log(bold('Accrete Status'));
  console.log('');

  // Display project info
  console.log(`Project: ${bold(projectConfig.project_name)}`);
  console.log(`Initialized: ${projectConfig.created_at}`);
  console.log(`Version: ${projectConfig.accrete_version}`);
  console.log('');

  // Display decision counts
  console.log(bold('Decision Records'));
  console.log('');

  // T039: Empty state handling
  if (counts.total === 0) {
    logInfo('No decision records yet.');
    console.log('');
    console.log('Create your first decision record:');
    console.log('  In Claude Code, run: /accrete:decide --type adr "Your decision title"');
  } else {
    // Show counts by type
    for (const type of VALID_DECISION_TYPES as DecisionType[]) {
      const info = DECISION_TYPE_INFO[type];
      const count = counts[type];
      const prefix = type.toUpperCase();
      const countStr = count.toString().padStart(3, ' ');

      if (count > 0) {
        console.log(`  ${prefix}: ${countStr}  ${info.name}`);
      } else {
        console.log(`  ${prefix}:   0  ${info.name}`);
      }
    }

    console.log('');
    console.log(`Total: ${formatCount(counts.total, 'decision')}`);
  }

  console.log('');
}

/**
 * Register the status command with Commander
 * T040: Command registration
 */
export function registerStatusCommand(program: Command): void {
  program
    .command('status')
    .description('Show Accrete status and decision counts')
    .action(async () => {
      try {
        await displayStatus(process.cwd());
      } catch (err) {
        logError(err instanceof Error ? err.message : 'Unknown error');
        process.exit(1);
      }
    });
}
