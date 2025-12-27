/**
 * T018: Filesystem service for directory and file operations
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Check if a path exists (file or directory)
 */
export async function exists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if a path is a directory
 */
export async function isDirectory(targetPath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(targetPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

/**
 * Create a directory and all parent directories if they don't exist
 */
export async function createDirectory(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

/**
 * Write content to a file, creating parent directories if needed
 */
export async function writeFile(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await createDirectory(dir);
  await fs.writeFile(filePath, content, 'utf-8');
}

/**
 * Read content from a file
 */
export async function readFile(filePath: string): Promise<string> {
  return fs.readFile(filePath, 'utf-8');
}

/**
 * Copy a file from source to destination
 */
export async function copyFile(src: string, dest: string): Promise<void> {
  const dir = path.dirname(dest);
  await createDirectory(dir);
  await fs.copyFile(src, dest);
}

/**
 * Rename/move a file or directory
 */
export async function rename(oldPath: string, newPath: string): Promise<void> {
  await fs.rename(oldPath, newPath);
}

/**
 * List files in a directory matching a pattern
 */
export async function listFiles(dirPath: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dirPath);
    return entries;
  } catch {
    return [];
  }
}

/**
 * Count files in a directory matching a pattern
 * T037: Extended for status command
 */
export async function countFilesMatching(
  dirPath: string,
  pattern: RegExp
): Promise<number> {
  try {
    const files = await listFiles(dirPath);
    return files.filter(file => pattern.test(file)).length;
  } catch {
    return 0;
  }
}

/**
 * Get the current working directory name
 */
export function getCurrentDirectoryName(): string {
  return path.basename(process.cwd());
}

/**
 * Resolve a path relative to the current working directory
 */
export function resolvePath(...segments: string[]): string {
  return path.resolve(process.cwd(), ...segments);
}
