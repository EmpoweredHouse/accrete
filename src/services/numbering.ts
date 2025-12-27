/**
 * T027: Numbering service for decision records
 *
 * Provides automatic numbering for new decision records by scanning
 * existing files in the decision directory.
 */

import type { DecisionType } from '../models/decision.js';
import { getDecisionTypePath } from '../models/config.js';
import * as fs from './filesystem.js';
import { extractNumberFromFilename } from '../utils/slugify.js';

/**
 * Get the next available number for a decision type
 * Scans existing files and returns max + 1
 */
export async function getNextNumber(
  type: DecisionType,
  basePath: string = process.cwd()
): Promise<number> {
  const typePath = getDecisionTypePath(type, basePath);

  // Get all files in the directory
  const files = await fs.listFiles(typePath);

  // Filter to markdown files and extract numbers
  const numbers = files
    .filter((file) => file.endsWith('.md'))
    .map((file) => extractNumberFromFilename(file))
    .filter((num): num is number => num !== null);

  // Return max + 1, or 1 if no existing decisions
  if (numbers.length === 0) {
    return 1;
  }

  return Math.max(...numbers) + 1;
}

/**
 * Get all existing decision numbers for a type
 * Useful for validation and listing
 */
export async function getExistingNumbers(
  type: DecisionType,
  basePath: string = process.cwd()
): Promise<number[]> {
  const typePath = getDecisionTypePath(type, basePath);

  const files = await fs.listFiles(typePath);

  return files
    .filter((file) => file.endsWith('.md'))
    .map((file) => extractNumberFromFilename(file))
    .filter((num): num is number => num !== null)
    .sort((a, b) => a - b);
}

/**
 * Check if a specific number exists for a decision type
 */
export async function numberExists(
  type: DecisionType,
  number: number,
  basePath: string = process.cwd()
): Promise<boolean> {
  const existing = await getExistingNumbers(type, basePath);
  return existing.includes(number);
}

/**
 * Get the count of decisions for a type
 */
export async function getDecisionCount(
  type: DecisionType,
  basePath: string = process.cwd()
): Promise<number> {
  const typePath = getDecisionTypePath(type, basePath);
  const files = await fs.listFiles(typePath);
  return files.filter((file) => file.endsWith('.md')).length;
}
