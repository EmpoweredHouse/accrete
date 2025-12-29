/**
 * T021-T025: Init command implementation
 *
 * Creates decision record infrastructure in a repository:
 * - .decisions/adr/, .decisions/pdr/, .decisions/sdr/ directories
 * - .gitkeep files in each decision subdirectory
 * - .accrete/ configuration directory
 * - .accrete/templates/ with decision templates
 * - .accrete/config.yml with project metadata
 */

import type { Command } from 'commander';
import type { DecisionType } from '../models/decision.js';
import { DECISION_TYPE_INFO, VALID_DECISION_TYPES } from '../models/decision.js';
import {
  CONFIG_DIR,
  getDecisionTypePath,
} from '../models/config.js';
import * as fs from '../services/filesystem.js';
import * as config from '../services/config.js';
import * as template from '../services/template.js';
import {
  logSuccess,
  logError,
  logWarning,
  logInfo,
  filepath,
  bold,
} from '../utils/errors.js';

interface InitOptions {
  force?: boolean;
  projectName?: string;
}

/**
 * Check if running in a git repository
 * T046: Git repository warning
 */
async function isGitRepository(basePath: string): Promise<boolean> {
  const gitPath = fs.resolvePath(basePath, '.git');
  return fs.exists(gitPath);
}

/**
 * Create .gitkeep file in a directory
 */
async function createGitkeep(dirPath: string): Promise<void> {
  const gitkeepPath = fs.resolvePath(dirPath, '.gitkeep');
  await fs.writeFile(gitkeepPath, '');
}

/**
 * Initialize Accrete in the current directory
 */
async function initializeAccrete(
  basePath: string,
  options: InitOptions
): Promise<void> {
  const isAlreadyInitialized = await config.isInitialized(basePath);

  // T022: Already-initialized detection
  if (isAlreadyInitialized && !options.force) {
    logError('Accrete is already initialized in this directory.');
    console.log('\nUse --force to reinstall templates (existing decisions will be preserved).');
    process.exit(1);
  }

  // T023: Handle --force flag
  if (isAlreadyInitialized && options.force) {
    logInfo('Reinstalling templates (existing decisions will be preserved)...');

    // Backup existing templates
    const backed = await template.backupTemplates(basePath);
    if (backed) {
      logInfo(`Templates backed up to ${filepath('.accrete/templates.bak/')}`);
    }
  }

  // T046: Git repository warning
  const isGitRepo = await isGitRepository(basePath);
  if (!isGitRepo) {
    logWarning('Not a git repository. Consider running "git init" first.');
  }

  // Create .decisions/ directory structure
  logInfo('Creating decision directories...');
  for (const type of VALID_DECISION_TYPES as DecisionType[]) {
    const typePath = getDecisionTypePath(type, basePath);
    await fs.createDirectory(typePath);
    await createGitkeep(typePath);
  }

  // Create .accrete/ configuration directory
  logInfo('Creating configuration directory...');
  const accretePath = fs.resolvePath(basePath, CONFIG_DIR);
  await fs.createDirectory(accretePath);

  // Create .accrete/templates/ directory and copy templates
  logInfo('Installing decision templates...');
  await template.copyBundledTemplates(basePath);

  // Install Claude Code skills to .claude/commands/
  logInfo('Installing Claude Code skills...');
  await template.copyClaudeCommands(basePath);

  // Create .accrete/config.yml if not exists or updating with new project name
  const existingConfig = await config.readConfig(basePath);
  if (!existingConfig || options.projectName) {
    logInfo('Creating configuration file...');
    const defaultConfig = config.createDefaultConfig(options.projectName);
    await config.writeConfig(defaultConfig, basePath);
  }

  // T025: Success messages with next step suggestions
  console.log('');
  logSuccess('Accrete initialized successfully!');
  console.log('');
  console.log('Created:');
  console.log(`  ${filepath('.decisions/')} - Decision records directory`);
  for (const type of VALID_DECISION_TYPES as DecisionType[]) {
    const info = DECISION_TYPE_INFO[type];
    console.log(`    ${filepath(type + '/')} - ${info.description}`);
  }
  console.log(`  ${filepath('.accrete/')} - Configuration directory`);
  console.log(`    ${filepath('config.yml')} - Project configuration`);
  console.log(`    ${filepath('templates/')} - Decision templates`);
  console.log(`  ${filepath('.claude/commands/')} - Claude Code skills`);
  console.log(`    ${filepath('accrete.decide.md')} - Create decision records`);
  console.log(`    ${filepath('accrete.inject.md')} - Inject context into CLAUDE.md`);
  console.log(`    ${filepath('accrete.search.md')} - Semantic search for decisions`);

  console.log('');
  console.log(bold('Next steps:'));
  console.log('  1. Create your first decision record:');
  console.log('     In Claude Code, run: /accrete.decide --type adr "Your decision title"');
  console.log('');
  console.log('  2. Inject decisions into CLAUDE.md for AI context:');
  console.log('     In Claude Code, run: /accrete.inject');
  console.log('');
  console.log('  3. View repository status:');
  console.log('     accrete status');
  console.log('');
  console.log('  4. Commit the new structure:');
  console.log('     git add .decisions/ .accrete/ .claude/');
  console.log('     git commit -m "Initialize Accrete decision records"');
}

/**
 * Register the init command with Commander
 * T024: Command registration
 */
export function registerInitCommand(program: Command): void {
  program
    .command('init')
    .description('Initialize Accrete in the current directory')
    .option('-f, --force', 'Reinstall templates (preserves existing decisions)')
    .option('-n, --project-name <name>', 'Project name (defaults to directory name)')
    .action(async (options: InitOptions) => {
      try {
        await initializeAccrete(process.cwd(), options);
      } catch (err) {
        logError(err instanceof Error ? err.message : 'Unknown error during initialization');
        process.exit(1);
      }
    });
}
