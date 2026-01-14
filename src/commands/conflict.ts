/**
 * Conflict Detection CLI Commands
 *
 * Provides commands for detecting and managing conflicts between decisions:
 * - conflict check <id>: Check specific decision for conflicts
 * - conflict scan: Scan entire repository for conflicts
 * - conflict dismiss <id>: Dismiss a detected conflict
 * - conflict restore <id>: Restore a dismissed conflict
 * - conflict list-dismissed: List all dismissed conflicts
 *
 * Feature: 006-decision-conflict-detection
 * Tasks: T023-T026, T032-T034, T048-T051
 */

import type { Command } from 'commander';
import chalk from 'chalk';
import type { Conflict, ConflictSeverity, ConflictType } from '../models/conflict.js';
import { createConflictService, ConflictService } from '../services/conflict/conflict-service.js';
import { IndexService } from '../services/index/index-service.js';
import { logError, logInfo, bold } from '../utils/errors.js';

/**
 * CLI options for conflict check command
 */
interface CheckCommandOptions {
  strict?: boolean;
  threshold?: string;
  json?: boolean;
  quiet?: boolean;
}

/**
 * CLI options for conflict scan command
 */
interface ScanCommandOptions {
  severity?: string;
  type?: string;
  includeDismissed?: boolean;
  json?: boolean;
  quiet?: boolean;
}

/**
 * CLI options for conflict dismiss command
 */
interface DismissCommandOptions {
  reason: string;
  expires?: string;
}

/**
 * CLI options for list-dismissed command
 */
interface ListDismissedOptions {
  json?: boolean;
  includeExpired?: boolean;
}

/**
 * Format severity with appropriate color
 */
function formatSeverity(severity: ConflictSeverity): string {
  switch (severity) {
    case 'critical':
      return chalk.red.bold('CRITICAL');
    case 'warning':
      return chalk.yellow('WARNING');
    case 'info':
      return chalk.cyan('INFO');
  }
}

/**
 * Format conflict type
 */
function formatType(type: ConflictType): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

/**
 * Format a single conflict for human-readable output
 */
function formatConflict(conflict: Conflict): void {
  console.log('');
  console.log(`${formatSeverity(conflict.severity)}: ${formatType(conflict.type)} conflict [${conflict.id}]`);
  console.log('');
  console.log(`  ${bold(conflict.primaryDecision)}`);
  console.log(`  ${bold(conflict.secondaryDecision)}`);
  console.log('');
  console.log(`  ${conflict.description}`);

  // Show evidence
  if (conflict.evidence.similarityScore !== undefined) {
    console.log(`  Similarity: ${Math.round(conflict.evidence.similarityScore * 100)}%`);
  }
  if (conflict.evidence.tagOverlap && conflict.evidence.tagOverlap.length > 0) {
    console.log(`  Tag overlap: ${conflict.evidence.tagOverlap.join(', ')}`);
  }
  if (conflict.evidence.cyclePath && conflict.evidence.cyclePath.length > 0) {
    console.log(`  Cycle: ${conflict.evidence.cyclePath.join(' → ')}`);
  }
  if (conflict.evidence.referencedStatus) {
    console.log(`  Referenced status: ${conflict.evidence.referencedStatus}`);
  }

  // Show resolutions if available
  if (conflict.resolutions && conflict.resolutions.length > 0) {
    console.log('');
    console.log('  Suggested resolutions:');
    conflict.resolutions.forEach((res, index) => {
      console.log(`    ${index + 1}. ${res.action} - ${res.description}`);
    });
  }

  console.log('');
  console.log('────────────────────────────────────────────────────');
}

/**
 * Format conflicts as JSON
 */
function formatConflictsJson(
  conflicts: Conflict[],
  summary: {
    decisionsScanned?: number;
    conflictsFound: number;
    bySeverity: Record<ConflictSeverity, number>;
    byType: Record<ConflictType, number>;
  },
): void {
  const output = {
    summary,
    conflicts: conflicts.map(c => ({
      id: c.id,
      type: c.type,
      severity: c.severity,
      decisions: c.decisions,
      primaryDecision: c.primaryDecision,
      secondaryDecision: c.secondaryDecision,
      description: c.description,
      evidence: c.evidence,
      resolutions: c.resolutions,
      detectedAt: c.detectedAt.toISOString(),
    })),
  };
  console.log(JSON.stringify(output, null, 2));
}

/**
 * Calculate summary statistics from conflicts
 */
function calculateSummary(
  conflicts: Conflict[],
  decisionsScanned?: number,
): {
  decisionsScanned?: number;
  conflictsFound: number;
  bySeverity: Record<ConflictSeverity, number>;
  byType: Record<ConflictType, number>;
} {
  const bySeverity: Record<ConflictSeverity, number> = {
    critical: 0,
    warning: 0,
    info: 0,
  };
  const byType: Record<ConflictType, number> = {
    semantic: 0,
    status: 0,
    structural: 0,
    scope: 0,
  };

  for (const conflict of conflicts) {
    bySeverity[conflict.severity]++;
    byType[conflict.type]++;
  }

  return {
    decisionsScanned,
    conflictsFound: conflicts.length,
    bySeverity,
    byType,
  };
}

/**
 * Create and configure the ConflictService
 */
async function initConflictService(): Promise<{ service: ConflictService; indexService: IndexService }> {
  const basePath = process.cwd();
  const indexService = new IndexService(basePath);

  // Check if index is initialized
  const status = await indexService.status();
  if (!status.initialized) {
    throw new Error('Semantic index not initialized. Run "accrete index init" first.');
  }

  const service = await createConflictService(basePath);
  return { service, indexService };
}

/**
 * Execute conflict check command
 */
async function executeCheck(
  decisionId: string,
  options: CheckCommandOptions,
): Promise<void> {
  let indexService: IndexService | null = null;

  try {
    const services = await initConflictService();
    indexService = services.indexService;
    const conflictService = services.service;

    // Parse threshold
    const threshold = options.threshold ? parseFloat(options.threshold) : 0.85;
    if (threshold < 0 || threshold > 1) {
      if (options.json) {
        console.log(JSON.stringify({ error: 'Threshold must be between 0 and 1' }));
      } else {
        logError('Threshold must be between 0 and 1.');
      }
      process.exit(2);
    }

    // Execute check
    const conflicts = await conflictService.check(decisionId, {
      strict: options.strict,
      threshold,
    });

    // Quiet mode - just exit with code
    if (options.quiet) {
      const hasCritical = conflicts.some(c => c.severity === 'critical');
      const hasAny = conflicts.length > 0;
      if (hasCritical || (options.strict && hasAny)) {
        process.exit(1);
      }
      process.exit(0);
    }

    // JSON output
    if (options.json) {
      const summary = calculateSummary(conflicts);
      formatConflictsJson(conflicts, summary);
      process.exit(0);
    }

    // Human-readable output
    console.log('');
    console.log(`Checking ${bold(decisionId)} for conflicts...`);

    if (conflicts.length === 0) {
      console.log('');
      logInfo('No conflicts found.');
      console.log('');
      process.exit(0);
    }

    // Display conflicts
    for (const conflict of conflicts) {
      formatConflict(conflict);
    }

    // Summary
    const summary = calculateSummary(conflicts);
    console.log('');
    console.log(`Check complete: ${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'} found`);
    console.log(`  CRITICAL: ${summary.bySeverity.critical} | WARNING: ${summary.bySeverity.warning} | INFO: ${summary.bySeverity.info}`);
    console.log('');

    // Exit code
    const hasCritical = summary.bySeverity.critical > 0;
    if (hasCritical || (options.strict && conflicts.length > 0)) {
      process.exit(1);
    }
    process.exit(0);
  } catch (err) {
    if (options.json) {
      console.log(JSON.stringify({ error: err instanceof Error ? err.message : 'Check failed' }));
    } else {
      logError(err instanceof Error ? err.message : 'Check failed');
    }
    process.exit(2);
  } finally {
    if (indexService) {
      await indexService.close();
    }
  }
}

/**
 * Execute conflict scan command
 */
async function executeScan(options: ScanCommandOptions): Promise<void> {
  let indexService: IndexService | null = null;

  try {
    const services = await initConflictService();
    indexService = services.indexService;
    const conflictService = services.service;

    // Parse severity filter
    let severityFilter: ConflictSeverity | undefined;
    if (options.severity) {
      const validSeverities = ['critical', 'warning', 'info'];
      if (!validSeverities.includes(options.severity)) {
        if (options.json) {
          console.log(JSON.stringify({ error: 'Invalid severity. Use: critical, warning, info' }));
        } else {
          logError('Invalid severity. Use: critical, warning, info');
        }
        process.exit(2);
      }
      severityFilter = options.severity as ConflictSeverity;
    }

    // Parse type filter
    let typeFilter: ConflictType | undefined;
    if (options.type) {
      const validTypes = ['semantic', 'status', 'structural', 'scope'];
      if (!validTypes.includes(options.type)) {
        if (options.json) {
          console.log(JSON.stringify({ error: 'Invalid type. Use: semantic, status, structural, scope' }));
        } else {
          logError('Invalid type. Use: semantic, status, structural, scope');
        }
        process.exit(2);
      }
      typeFilter = options.type as ConflictType;
    }

    // Execute scan
    if (!options.quiet && !options.json) {
      console.log('');
      logInfo('Scanning decisions for conflicts...');
    }

    const result = await conflictService.scan({
      severity: severityFilter,
      type: typeFilter,
      includeDismissed: options.includeDismissed,
    });

    // Quiet mode - just exit with code
    if (options.quiet) {
      const hasCritical = result.conflicts.some(c => c.severity === 'critical');
      process.exit(hasCritical ? 1 : 0);
    }

    // JSON output
    if (options.json) {
      formatConflictsJson(result.conflicts, result.summary);
      process.exit(result.conflicts.some(c => c.severity === 'critical') ? 1 : 0);
    }

    // Human-readable output
    console.log(`Scanned ${result.summary.decisionsScanned} decisions for conflicts...`);

    if (result.conflicts.length === 0) {
      console.log('');
      logInfo('No conflicts found.');
      console.log('');
      process.exit(0);
    }

    // Display conflicts
    for (const conflict of result.conflicts) {
      formatConflict(conflict);
    }

    // Summary
    const summary = result.summary;
    console.log('');
    console.log(`Scan complete: ${result.conflicts.length} conflict${result.conflicts.length === 1 ? '' : 's'} found`);
    console.log(`  CRITICAL: ${summary.bySeverity.critical} | WARNING: ${summary.bySeverity.warning} | INFO: ${summary.bySeverity.info}`);
    console.log('');

    // Exit code: 1 if critical conflicts found
    process.exit(summary.bySeverity.critical > 0 ? 1 : 0);
  } catch (err) {
    if (options.json) {
      console.log(JSON.stringify({ error: err instanceof Error ? err.message : 'Scan failed' }));
    } else {
      logError(err instanceof Error ? err.message : 'Scan failed');
    }
    process.exit(2);
  } finally {
    if (indexService) {
      await indexService.close();
    }
  }
}

/**
 * Execute conflict dismiss command
 */
async function executeDismiss(
  conflictId: string,
  options: DismissCommandOptions,
): Promise<void> {
  let indexService: IndexService | null = null;

  try {
    // Validate reason length
    if (!options.reason || options.reason.length < 10) {
      logError('Reason must be at least 10 characters.');
      process.exit(2);
    }

    const services = await initConflictService();
    indexService = services.indexService;
    const conflictService = services.service;

    // Parse expires date if provided
    let expiresAt: Date | undefined;
    if (options.expires) {
      expiresAt = new Date(options.expires);
      if (isNaN(expiresAt.getTime())) {
        logError('Invalid expiry date. Use ISO 8601 format (e.g., 2026-06-01).');
        process.exit(2);
      }
      if (expiresAt <= new Date()) {
        logError('Expiry date must be in the future.');
        process.exit(2);
      }
    }

    // Execute dismiss
    await conflictService.dismiss(conflictId, options.reason, expiresAt);

    console.log('');
    console.log(`Dismissed conflict: ${bold(conflictId)}`);
    console.log('');
    console.log(`  Reason: ${options.reason}`);
    console.log(`  Expires: ${expiresAt ? expiresAt.toISOString().split('T')[0] : 'Never'}`);
    console.log('');
    console.log('  Dismissal saved to .accrete/conflicts.yml');
    console.log('');
    process.exit(0);
  } catch (err) {
    logError(err instanceof Error ? err.message : 'Dismiss failed');
    process.exit(1);
  } finally {
    if (indexService) {
      await indexService.close();
    }
  }
}

/**
 * Execute conflict restore command
 */
async function executeRestore(conflictId: string): Promise<void> {
  let indexService: IndexService | null = null;

  try {
    const services = await initConflictService();
    indexService = services.indexService;
    const conflictService = services.service;

    await conflictService.restore(conflictId);

    console.log('');
    console.log(`Restored conflict: ${bold(conflictId)}`);
    console.log('');
    console.log('  The conflict will appear in future scans.');
    console.log('  Dismissal removed from .accrete/conflicts.yml');
    console.log('');
    process.exit(0);
  } catch (err) {
    logError(err instanceof Error ? err.message : 'Restore failed');
    process.exit(1);
  } finally {
    if (indexService) {
      await indexService.close();
    }
  }
}

/**
 * Execute list-dismissed command
 */
async function executeListDismissed(options: ListDismissedOptions): Promise<void> {
  let indexService: IndexService | null = null;

  try {
    const services = await initConflictService();
    indexService = services.indexService;
    const conflictService = services.service;

    let dismissed = await conflictService.getDismissed();

    // Filter expired if not including them
    if (!options.includeExpired) {
      const now = new Date();
      dismissed = dismissed.filter(d => !d.expiresAt || d.expiresAt > now);
    }

    // JSON output
    if (options.json) {
      console.log(JSON.stringify({
        dismissed: dismissed.map(d => ({
          id: d.id,
          type: d.type,
          decisions: d.decisions,
          dismissedAt: d.dismissedAt.toISOString(),
          justification: d.justification,
          expiresAt: d.expiresAt?.toISOString() ?? null,
        })),
        total: dismissed.length,
      }, null, 2));
      process.exit(0);
    }

    // Human-readable output
    console.log('');
    console.log(bold('Dismissed conflicts:'));
    console.log('');

    if (dismissed.length === 0) {
      logInfo('No dismissed conflicts.');
      console.log('');
      process.exit(0);
    }

    for (const d of dismissed) {
      console.log(`  ${bold(d.id)} (${d.type})`);
      console.log(`    Decisions: ${d.decisions.join(', ')}`);
      console.log(`    Reason: ${d.justification}`);
      console.log(`    Dismissed: ${d.dismissedAt.toISOString().split('T')[0]}`);

      if (d.expiresAt) {
        const daysUntil = Math.ceil((d.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
        if (daysUntil > 0) {
          console.log(`    Expires: ${d.expiresAt.toISOString().split('T')[0]} (in ${daysUntil} day${daysUntil === 1 ? '' : 's'})`);
        } else {
          console.log(`    Expires: ${d.expiresAt.toISOString().split('T')[0]} ${chalk.red('(expired)')}`);
        }
      } else {
        console.log('    Expires: Never');
      }
      console.log('');
    }

    console.log(`Total: ${dismissed.length} dismissed conflict${dismissed.length === 1 ? '' : 's'}`);
    console.log('');
    process.exit(0);
  } catch (err) {
    if (options.json) {
      console.log(JSON.stringify({ error: err instanceof Error ? err.message : 'List dismissed failed' }));
    } else {
      logError(err instanceof Error ? err.message : 'List dismissed failed');
    }
    process.exit(1);
  } finally {
    if (indexService) {
      await indexService.close();
    }
  }
}

/**
 * Register the conflict command group with all subcommands
 *
 * Exit codes:
 * - 0: Success, no conflicts found or conflicts found but none critical
 * - 1: Critical conflicts found or error
 * - 2: Input validation error or decision not found
 */
export function registerConflictCommand(program: Command): void {
  const conflictCommand = program
    .command('conflict')
    .description('Detect and manage conflicts between decisions');

  // T024: conflict check <id>
  conflictCommand
    .command('check')
    .description('Check a specific decision for conflicts')
    .argument('<decision-id>', 'ID of decision to check (e.g., ADR-005)')
    .option('--strict', 'Fail on any conflict (not just critical)')
    .option('--threshold <n>', 'Semantic similarity threshold (0.0 to 1.0)', '0.85')
    .option('--json', 'Output as JSON')
    .option('-q, --quiet', 'Only exit code, no output')
    .action(async (decisionId: string, options: CheckCommandOptions) => {
      await executeCheck(decisionId, options);
    });

  // T032: conflict scan
  conflictCommand
    .command('scan')
    .description('Scan repository for conflicts between decisions')
    .option('-s, --severity <level>', 'Filter by severity: critical, warning, info')
    .option('-t, --type <type>', 'Filter by type: semantic, status, structural, scope')
    .option('--include-dismissed', 'Include previously dismissed conflicts')
    .option('--json', 'Output as JSON')
    .option('-q, --quiet', 'Only output conflict count')
    .action(async (options: ScanCommandOptions) => {
      await executeScan(options);
    });

  // T048: conflict dismiss <id>
  conflictCommand
    .command('dismiss')
    .description('Dismiss a detected conflict with justification')
    .argument('<conflict-id>', 'ID of conflict to dismiss')
    .requiredOption('-r, --reason <text>', 'Justification for dismissal (min 10 chars)')
    .option('--expires <date>', 'Expiry date (ISO 8601, e.g., 2026-06-01)')
    .action(async (conflictId: string, options: DismissCommandOptions) => {
      await executeDismiss(conflictId, options);
    });

  // T049: conflict restore <id>
  conflictCommand
    .command('restore')
    .description('Restore a dismissed conflict')
    .argument('<conflict-id>', 'ID of conflict to restore')
    .action(async (conflictId: string) => {
      await executeRestore(conflictId);
    });

  // T050: conflict list-dismissed
  conflictCommand
    .command('list-dismissed')
    .description('List all dismissed conflicts')
    .option('--json', 'Output as JSON')
    .option('--include-expired', 'Show expired dismissals')
    .action(async (options: ListDismissedOptions) => {
      await executeListDismissed(options);
    });
}
