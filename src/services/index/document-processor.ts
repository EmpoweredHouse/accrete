/**
 * T014-T018: DocumentProcessor implementation
 *
 * Service for parsing and discovering decision records.
 */

import { createHash } from 'crypto';
import { readFile, readdir, stat } from 'fs/promises';
import { join, relative } from 'path';
import yaml from 'js-yaml';
import type { DecisionRecord } from '../../models/decision-record.js';
import type { DecisionType, DecisionStatus } from '../../models/decision.js';

/**
 * T014: Interface for document processing
 */
export interface IDocumentProcessor {
  /**
   * Parse a decision record file
   * @param path - Path to the markdown file
   * @returns Parsed decision record
   */
  parse(path: string): Promise<DecisionRecord>;

  /**
   * Discover all decision records in the repository
   * @returns Array of file paths
   */
  discover(): Promise<string[]>;

  /**
   * Calculate content hash for change detection
   * @param content - File content
   * @returns SHA-256 hash
   */
  hash(content: string): string;

  /**
   * Extract excerpt from content
   * @param content - Full markdown content
   * @param maxLength - Maximum excerpt length
   * @returns Truncated excerpt
   */
  excerpt(content: string, maxLength?: number): string;
}

/**
 * YAML frontmatter structure
 * Note: js-yaml automatically converts date strings to Date objects
 */
interface FrontmatterData {
  type?: string;
  number?: number;
  title?: string;
  status?: string;
  date?: string | Date;
  authors?: string[];
  tags?: string[];
  superseded_by?: string;
  supersedes?: string;
}

/**
 * T015-T018: DocumentProcessor implementation
 */
export class DocumentProcessor implements IDocumentProcessor {
  private readonly decisionsDir: string;
  private readonly rootDir: string;

  constructor(rootDir: string = process.cwd()) {
    this.rootDir = rootDir;
    this.decisionsDir = join(rootDir, '.decisions');
  }

  /**
   * T015: Parse a decision record file
   */
  async parse(path: string): Promise<DecisionRecord> {
    const absolutePath = path.startsWith('/') ? path : join(this.rootDir, path);
    const content = await readFile(absolutePath, 'utf-8');

    // Extract frontmatter and body
    const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);

    if (!frontmatterMatch) {
      throw new Error(`Invalid decision record format: ${path} - missing YAML frontmatter`);
    }

    const [, frontmatterYaml, body] = frontmatterMatch;
    const frontmatter = yaml.load(frontmatterYaml) as FrontmatterData;

    // Validate required fields
    if (!frontmatter.type || !frontmatter.title || !frontmatter.status) {
      throw new Error(`Invalid decision record: ${path} - missing required frontmatter fields`);
    }

    // Generate ID from type and number (e.g., "ADR-001")
    const typePrefix = frontmatter.type.toUpperCase();
    const number = frontmatter.number?.toString().padStart(3, '0') || '000';
    const id = `${typePrefix}-${number}`;

    // Get relative path from root
    const relativePath = path.startsWith('/') ? relative(this.rootDir, path) : path;

    // Handle date - js-yaml converts date strings to Date objects
    let dateStr: string;
    if (frontmatter.date instanceof Date) {
      dateStr = frontmatter.date.toISOString().split('T')[0];
    } else if (typeof frontmatter.date === 'string') {
      dateStr = frontmatter.date;
    } else {
      dateStr = new Date().toISOString().split('T')[0];
    }

    return {
      id,
      path: relativePath,
      type: frontmatter.type as DecisionType,
      title: frontmatter.title,
      status: frontmatter.status as DecisionStatus,
      date: dateStr,
      authors: frontmatter.authors || [],
      tags: frontmatter.tags || [],
      content: body.trim(),
      supersededBy: frontmatter.superseded_by,
      supersedes: frontmatter.supersedes,
    };
  }

  /**
   * T016: Discover all decision records
   */
  async discover(): Promise<string[]> {
    const paths: string[] = [];

    try {
      // Check if .decisions directory exists
      await stat(this.decisionsDir);
    } catch {
      return paths; // No decisions directory
    }

    // Recursively find all .md files in .decisions/
    await this.findMarkdownFiles(this.decisionsDir, paths);

    return paths;
  }

  /**
   * Recursively find markdown files
   */
  private async findMarkdownFiles(dir: string, results: string[]): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = join(dir, entry.name);

      if (entry.isDirectory()) {
        await this.findMarkdownFiles(fullPath, results);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        // Return relative path from root
        results.push(relative(this.rootDir, fullPath));
      }
    }
  }

  /**
   * T017: Calculate SHA-256 content hash
   */
  hash(content: string): string {
    return createHash('sha256').update(content).digest('hex');
  }

  /**
   * T018: Extract excerpt from content
   */
  excerpt(content: string, maxLength: number = 200): string {
    // Remove markdown formatting for cleaner excerpt
    let clean = content
      .replace(/^#+\s+.*/gm, '') // Remove headers
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Replace links with text
      .replace(/[*_`]/g, '') // Remove emphasis markers
      .replace(/\n+/g, ' ') // Replace newlines with spaces
      .trim();

    if (clean.length <= maxLength) {
      return clean;
    }

    // Truncate at word boundary
    const truncated = clean.substring(0, maxLength);
    const lastSpace = truncated.lastIndexOf(' ');

    return (lastSpace > 0 ? truncated.substring(0, lastSpace) : truncated) + '...';
  }
}
