/**
 * T020, T028: Template service for managing decision record templates
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DecisionType } from '../models/decision.js';
import { DECISION_TYPE_INFO } from '../models/decision.js';
import { getTemplatesPath, TEMPLATES_BACKUP_DIR, CONFIG_DIR } from '../models/config.js';
import * as fs from './filesystem.js';

// Get the directory where this module is located
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Get the path to bundled templates in the package
 */
function getBundledTemplatesPath(): string {
  // Templates are in the project root's templates/ directory
  // Since tsup bundles everything into dist/index.js, we need to go up one level
  return path.resolve(__dirname, '../templates');
}

/**
 * Copy bundled templates to .accrete/templates/
 */
export async function copyBundledTemplates(
  basePath: string = process.cwd()
): Promise<void> {
  const bundledPath = getBundledTemplatesPath();
  const targetPath = getTemplatesPath(basePath);

  // Ensure target directory exists
  await fs.createDirectory(targetPath);

  // Copy each template type
  for (const type of Object.keys(DECISION_TYPE_INFO) as DecisionType[]) {
    const info = DECISION_TYPE_INFO[type];
    const srcPath = path.join(bundledPath, info.templateFile);
    const destPath = path.join(targetPath, info.templateFile);

    // Check if source template exists
    if (await fs.exists(srcPath)) {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

/**
 * Claude Code skills to install (inside accrete/ subdirectory for colon-namespaced access)
 */
const CLAUDE_SKILLS = [
  'decide.md',  // Create decision records
  'inject.md',  // Inject decision context into CLAUDE.md
  'search.md',  // Semantic search for decisions
];

/**
 * Copy Claude Code skills to .claude/commands/accrete/
 * This installs the /accrete:decide, /accrete:inject, and /accrete:search skills into the user's project
 */
export async function copyClaudeCommands(
  basePath: string = process.cwd()
): Promise<void> {
  const bundledPath = getBundledTemplatesPath();
  const srcDir = path.join(bundledPath, 'claude-commands', 'accrete');
  const destDir = path.join(basePath, '.claude', 'commands', 'accrete');

  // Ensure target directory exists
  await fs.createDirectory(destDir);

  // Copy all Claude skills
  for (const skillFile of CLAUDE_SKILLS) {
    const srcPath = path.join(srcDir, skillFile);
    const destPath = path.join(destDir, skillFile);

    if (await fs.exists(srcPath)) {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

/**
 * Check if Claude commands exist in .claude/commands/accrete/
 */
export async function claudeCommandsExist(
  basePath: string = process.cwd()
): Promise<boolean> {
  const skillPath = path.join(basePath, '.claude', 'commands', 'accrete', 'decide.md');
  return fs.exists(skillPath);
}

/**
 * Backup existing templates to .accrete/templates.bak/
 */
export async function backupTemplates(
  basePath: string = process.cwd()
): Promise<boolean> {
  const templatesPath = getTemplatesPath(basePath);
  const backupPath = fs.resolvePath(basePath, CONFIG_DIR, TEMPLATES_BACKUP_DIR);

  // Check if templates directory exists
  if (!(await fs.exists(templatesPath))) {
    return false;
  }

  // Check if backup exists (we'll overwrite it)
  // Backup doesn't exist is fine, we'll create it

  // Rename templates to templates.bak
  try {
    // Create backup directory
    await fs.createDirectory(backupPath);

    // Copy each file to backup
    const files = await fs.listFiles(templatesPath);
    for (const file of files) {
      const srcPath = path.join(templatesPath, file);
      const destPath = path.join(backupPath, file);
      await fs.copyFile(srcPath, destPath);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if templates exist in .accrete/templates/
 */
export async function templatesExist(
  basePath: string = process.cwd()
): Promise<boolean> {
  const templatesPath = getTemplatesPath(basePath);
  return fs.exists(templatesPath);
}

/**
 * Load a template from .accrete/templates/
 * T028: Extended for LLM skill usage
 */
export async function loadTemplate(
  type: DecisionType,
  basePath: string = process.cwd()
): Promise<string | null> {
  const info = DECISION_TYPE_INFO[type];
  const templatePath = path.join(getTemplatesPath(basePath), info.templateFile);

  try {
    return await fs.readFile(templatePath);
  } catch {
    return null;
  }
}

/**
 * Get template sections for LLM guidance
 * T028: Parse template to identify key sections
 */
export function parseTemplateSections(templateContent: string): string[] {
  const sectionPattern = /^## (.+)$/gm;
  const sections: string[] = [];
  let match;

  while ((match = sectionPattern.exec(templateContent)) !== null) {
    sections.push(match[1]);
  }

  return sections;
}

/**
 * T028: Generate YAML frontmatter for a new decision record
 */
export interface FrontmatterOptions {
  type: DecisionType;
  number: number;
  title: string;
  authors?: string[];
  tags?: string[];
  status?: 'proposed' | 'accepted' | 'deprecated' | 'superseded';
}

export function generateFrontmatter(options: FrontmatterOptions): string {
  const {
    type,
    number,
    title,
    authors = [],
    tags = [],
    status = 'proposed',
  } = options;

  const date = new Date().toISOString().split('T')[0];

  const lines = [
    '---',
    `type: ${type}`,
    `number: ${number}`,
    `title: "${title}"`,
    `status: ${status}`,
    `date: ${date}`,
    `authors: [${authors.map((a) => `"${a}"`).join(', ')}]`,
    `tags: [${tags.map((t) => `"${t}"`).join(', ')}]`,
    '---',
  ];

  return lines.join('\n');
}

/**
 * T028: Get template content with placeholder text removed
 * Returns the template sections structure for LLM to fill in
 */
export async function getTemplateStructure(
  type: DecisionType,
  basePath: string = process.cwd()
): Promise<{ sections: string[]; content: string } | null> {
  const content = await loadTemplate(type, basePath);
  if (!content) {
    return null;
  }

  const sections = parseTemplateSections(content);
  return { sections, content };
}
