/**
 * T019: Configuration service for Accrete config file handling
 */

import yaml from 'js-yaml';
import type { AccreteConfig } from '../models/config.js';
import {
  CONFIG_DIR,
  DECISIONS_DIR,
  getConfigPath,
} from '../models/config.js';
import * as fs from './filesystem.js';

// Package version (should match package.json)
const ACCRETE_VERSION = '1.0.0';

/**
 * Check if Accrete is initialized in the given directory
 * Returns true if either .accrete/ or .decisions/ exists
 */
export async function isInitialized(basePath: string = process.cwd()): Promise<boolean> {
  const accretePath = fs.resolvePath(basePath, CONFIG_DIR);
  const decisionsPath = fs.resolvePath(basePath, DECISIONS_DIR);

  const [accreteExists, decisionsExists] = await Promise.all([
    fs.exists(accretePath),
    fs.exists(decisionsPath),
  ]);

  return accreteExists || decisionsExists;
}

/**
 * Get the current date in ISO 8601 format (YYYY-MM-DD)
 */
export function getISODate(): string {
  return new Date().toISOString().split('T')[0];
}

/**
 * Create a new AccreteConfig with default values
 */
export function createDefaultConfig(projectName?: string): AccreteConfig {
  return {
    project_name: projectName || fs.getCurrentDirectoryName(),
    created_at: getISODate(),
    accrete_version: ACCRETE_VERSION,
  };
}

/**
 * Write the config file to .accrete/config.yml
 */
export async function writeConfig(
  config: AccreteConfig,
  basePath: string = process.cwd()
): Promise<void> {
  const configPath = getConfigPath(basePath);
  const content = yaml.dump(config, { indent: 2 });
  await fs.writeFile(configPath, content);
}

/**
 * Read the config file from .accrete/config.yml
 */
export async function readConfig(
  basePath: string = process.cwd()
): Promise<AccreteConfig | null> {
  const configPath = getConfigPath(basePath);

  try {
    const content = await fs.readFile(configPath);
    const config = yaml.load(content) as AccreteConfig;
    return config;
  } catch {
    return null;
  }
}

/**
 * Get the Accrete version
 */
export function getVersion(): string {
  return ACCRETE_VERSION;
}
