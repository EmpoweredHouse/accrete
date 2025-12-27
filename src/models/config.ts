/**
 * Accrete configuration types
 */

// T012: Project-level configuration stored in .accrete/config.yml
export interface AccreteConfig {
  project_name: string;
  created_at: string; // ISO 8601 format (YYYY-MM-DD)
  accrete_version: string;
}

// Configuration file paths
export const CONFIG_DIR = '.accrete';
export const CONFIG_FILE = 'config.yml';
export const TEMPLATES_DIR = 'templates';
export const TEMPLATES_BACKUP_DIR = 'templates.bak';

// Decision storage paths
export const DECISIONS_DIR = '.decisions';

/**
 * Get the full path to the config file
 */
export function getConfigPath(basePath: string): string {
  return `${basePath}/${CONFIG_DIR}/${CONFIG_FILE}`;
}

/**
 * Get the full path to the templates directory
 */
export function getTemplatesPath(basePath: string): string {
  return `${basePath}/${CONFIG_DIR}/${TEMPLATES_DIR}`;
}

/**
 * Get the full path to the decisions directory
 */
export function getDecisionsPath(basePath: string): string {
  return `${basePath}/${DECISIONS_DIR}`;
}

/**
 * Get the full path to a specific decision type directory
 * e.g., .decisions/adr/, .decisions/pdr/, .decisions/sdr/
 */
export function getDecisionTypePath(type: string, basePath: string): string {
  return `${basePath}/${DECISIONS_DIR}/${type}`;
}
