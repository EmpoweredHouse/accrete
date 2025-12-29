/**
 * T019-T023: IndexService implementation
 *
 * Core service for managing the LanceDB vector index.
 */

import { connect, type Connection, type Table } from '@lancedb/lancedb';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { dirname, join } from 'path';
import type { DecisionVector } from '../../models/decision-vector.js';
import { DECISIONS_TABLE_NAME } from '../../models/decision-vector.js';
import type { IndexState } from '../../models/index-state.js';
import { createInitialIndexState, INDEX_STATE_FILE } from '../../models/index-state.js';
import type { EmbeddingService } from '../embedding/embedding-service.js';
import { LocalEmbedder } from '../embedding/local-embedder.js';
import { DocumentProcessor, type IDocumentProcessor } from './document-processor.js';

/**
 * T019: IndexService interface
 */
export interface IIndexService {
  /**
   * Initialize the index (create table if not exists)
   * @returns Success status
   */
  initialize(): Promise<{ success: boolean; documentCount: number }>;

  /**
   * Index a single decision record
   * @param path - Path to the decision file
   * @returns Indexing result
   */
  indexDocument(path: string): Promise<{
    success: boolean;
    id: string;
    action: 'created' | 'updated' | 'skipped';
  }>;

  /**
   * Rebuild entire index from scratch
   * @param options - Rebuild options
   * @returns Rebuild summary
   */
  rebuild(options?: {
    verbose?: boolean;
    onProgress?: (current: number, total: number) => void;
  }): Promise<{
    success: boolean;
    indexed: number;
    failed: number;
    duration: number;
  }>;

  /**
   * Sync index with filesystem changes
   * @returns Sync summary
   */
  sync(): Promise<{
    added: number;
    updated: number;
    removed: number;
    unchanged: number;
  }>;

  /**
   * Get index status
   * @returns Current index state
   */
  status(): Promise<{
    initialized: boolean;
    documentCount: number;
    lastSync: string | null;
    embeddingModel: string;
    healthy: boolean;
  }>;

  /**
   * Remove a document from the index
   * @param path - Path to the decision file
   */
  removeDocument(path: string): Promise<boolean>;

  /**
   * Get the LanceDB table for direct queries
   */
  getTable(): Promise<Table | null>;
}

/**
 * T020-T023: IndexService implementation
 */
export class IndexService implements IIndexService {
  private readonly rootDir: string;
  private readonly dbPath: string;
  private readonly statePath: string;
  private readonly embeddingService: EmbeddingService;
  private readonly documentProcessor: IDocumentProcessor;

  private db: Connection | null = null;
  private table: Table | null = null;
  private state: IndexState | null = null;

  constructor(
    rootDir: string = process.cwd(),
    embeddingService?: EmbeddingService,
    documentProcessor?: IDocumentProcessor,
  ) {
    this.rootDir = rootDir;
    this.dbPath = join(rootDir, '.lancedb');
    this.statePath = join(rootDir, INDEX_STATE_FILE);
    this.embeddingService = embeddingService || LocalEmbedder.getInstance();
    this.documentProcessor = documentProcessor || new DocumentProcessor(rootDir);
  }

  /**
   * Connect to LanceDB
   */
  private async connect(): Promise<Connection> {
    if (!this.db) {
      // Ensure directory exists
      await mkdir(this.dbPath, { recursive: true });
      this.db = await connect(this.dbPath);
    }
    return this.db;
  }

  /**
   * Load or create index state
   */
  private async loadState(): Promise<IndexState> {
    if (this.state) {
      return this.state;
    }

    try {
      const content = await readFile(this.statePath, 'utf-8');
      this.state = JSON.parse(content) as IndexState;
    } catch {
      // State file doesn't exist, create new
      this.state = createInitialIndexState(this.embeddingService.getModelName());
    }

    return this.state;
  }

  /**
   * Save index state
   */
  private async saveState(): Promise<void> {
    if (!this.state) return;

    await mkdir(dirname(this.statePath), { recursive: true });
    await writeFile(this.statePath, JSON.stringify(this.state, null, 2));
  }

  /**
   * T021: Initialize the index
   */
  async initialize(): Promise<{ success: boolean; documentCount: number }> {
    try {
      const db = await this.connect();
      const state = await this.loadState();

      // Check if table exists
      const tables = await db.tableNames();

      if (!tables.includes(DECISIONS_TABLE_NAME)) {
        // Create empty table with schema
        // LanceDB requires at least one record to infer schema
        // We'll create it on first index operation
        this.table = null;
      } else {
        this.table = await db.openTable(DECISIONS_TABLE_NAME);
      }

      return {
        success: true,
        documentCount: state.documentCount,
      };
    } catch (error) {
      console.error('Failed to initialize index:', error);
      return { success: false, documentCount: 0 };
    }
  }

  /**
   * T022: Index a single document
   */
  async indexDocument(path: string): Promise<{
    success: boolean;
    id: string;
    action: 'created' | 'updated' | 'skipped';
  }> {
    try {
      const db = await this.connect();
      const state = await this.loadState();

      // Parse the decision record
      const record = await this.documentProcessor.parse(path);

      // Read file content for hashing
      const absolutePath = path.startsWith('/') ? path : join(this.rootDir, path);
      const content = await readFile(absolutePath, 'utf-8');
      const contentHash = this.documentProcessor.hash(content);

      // Check if document needs updating
      const existingDoc = state.documents[path];
      if (existingDoc && existingDoc.contentHash === contentHash) {
        return { success: true, id: record.id, action: 'skipped' };
      }

      // Generate embedding
      const textToEmbed = `${record.title}\n\n${record.content}`;
      const vector = await this.embeddingService.embed(textToEmbed);

      // Create decision vector
      const decisionVector: DecisionVector = {
        id: record.id,
        path: record.path,
        type: record.type,
        title: record.title,
        status: record.status,
        date: record.date,
        content: record.content,
        contentHash,
        vector,
        indexedAt: new Date().toISOString(),
      };

      // Get or create table
      const tables = await db.tableNames();

      // Cast to Record<string, unknown>[] for LanceDB compatibility
      const vectorData = [decisionVector] as unknown as Record<string, unknown>[];

      if (!tables.includes(DECISIONS_TABLE_NAME)) {
        // Create table with first record
        this.table = await db.createTable(DECISIONS_TABLE_NAME, vectorData);
      } else {
        if (!this.table) {
          this.table = await db.openTable(DECISIONS_TABLE_NAME);
        }

        // Check if document exists
        if (existingDoc) {
          // Delete existing and add new (LanceDB doesn't have native upsert)
          await this.table.delete(`id = '${record.id}'`);
        }

        await this.table.add(vectorData);
      }

      // Update state
      const action = existingDoc ? 'updated' : 'created';
      state.documents[path] = {
        id: record.id,
        contentHash,
        indexedAt: decisionVector.indexedAt,
      };
      state.documentCount = Object.keys(state.documents).length;
      state.lastSync = new Date().toISOString();
      await this.saveState();

      return { success: true, id: record.id, action };
    } catch (error) {
      console.error(`Failed to index document ${path}:`, error);
      return { success: false, id: '', action: 'skipped' };
    }
  }

  /**
   * T023: Rebuild entire index
   */
  async rebuild(options?: {
    verbose?: boolean;
    onProgress?: (current: number, total: number) => void;
  }): Promise<{
    success: boolean;
    indexed: number;
    failed: number;
    duration: number;
  }> {
    const startTime = Date.now();
    let indexed = 0;
    let failed = 0;

    try {
      const db = await this.connect();

      // Drop existing table if it exists
      const tables = await db.tableNames();
      if (tables.includes(DECISIONS_TABLE_NAME)) {
        await db.dropTable(DECISIONS_TABLE_NAME);
      }
      this.table = null;

      // Reset state
      this.state = createInitialIndexState(this.embeddingService.getModelName());

      // Discover all decision records
      const paths = await this.documentProcessor.discover();
      const total = paths.length;

      if (options?.verbose) {
        console.log(`Found ${total} decision records to index`);
      }

      // Index each document
      for (let i = 0; i < paths.length; i++) {
        const path = paths[i];
        const result = await this.indexDocument(path);

        if (result.success) {
          indexed++;
        } else {
          failed++;
        }

        if (options?.onProgress) {
          options.onProgress(i + 1, total);
        }
      }

      // Update state
      this.state.lastRebuild = new Date().toISOString();
      await this.saveState();

      const duration = Date.now() - startTime;

      return { success: true, indexed, failed, duration };
    } catch (error) {
      console.error('Failed to rebuild index:', error);
      const duration = Date.now() - startTime;
      return { success: false, indexed, failed, duration };
    }
  }

  /**
   * Sync index with filesystem changes
   */
  async sync(): Promise<{
    added: number;
    updated: number;
    removed: number;
    unchanged: number;
  }> {
    let added = 0;
    let updated = 0;
    let removed = 0;
    let unchanged = 0;

    try {
      const state = await this.loadState();

      // Discover current files
      const currentPaths = await this.documentProcessor.discover();
      const currentPathSet = new Set(currentPaths);

      // Find removed documents
      const existingPaths = Object.keys(state.documents);
      for (const path of existingPaths) {
        if (!currentPathSet.has(path)) {
          await this.removeDocument(path);
          removed++;
        }
      }

      // Index new and updated documents
      for (const path of currentPaths) {
        const result = await this.indexDocument(path);

        if (result.action === 'created') {
          added++;
        } else if (result.action === 'updated') {
          updated++;
        } else {
          unchanged++;
        }
      }

      // Update sync timestamp
      state.lastSync = new Date().toISOString();
      await this.saveState();

      return { added, updated, removed, unchanged };
    } catch (error) {
      console.error('Failed to sync index:', error);
      return { added, updated, removed, unchanged };
    }
  }

  /**
   * Get index status
   */
  async status(): Promise<{
    initialized: boolean;
    documentCount: number;
    lastSync: string | null;
    embeddingModel: string;
    healthy: boolean;
  }> {
    try {
      const db = await this.connect();
      const state = await this.loadState();
      const tables = await db.tableNames();
      const initialized = tables.includes(DECISIONS_TABLE_NAME);

      return {
        initialized,
        documentCount: state.documentCount,
        lastSync: state.lastSync || null,
        embeddingModel: state.embeddingModel,
        healthy: initialized,
      };
    } catch {
      return {
        initialized: false,
        documentCount: 0,
        lastSync: null,
        embeddingModel: this.embeddingService.getModelName(),
        healthy: false,
      };
    }
  }

  /**
   * Remove a document from the index
   */
  async removeDocument(path: string): Promise<boolean> {
    try {
      const state = await this.loadState();
      const docState = state.documents[path];

      if (!docState) {
        return false; // Document not in index
      }

      if (this.table) {
        await this.table.delete(`id = '${docState.id}'`);
      }

      delete state.documents[path];
      state.documentCount = Object.keys(state.documents).length;
      await this.saveState();

      return true;
    } catch (error) {
      console.error(`Failed to remove document ${path}:`, error);
      return false;
    }
  }

  /**
   * Get the LanceDB table for direct queries
   */
  async getTable(): Promise<Table | null> {
    if (this.table) {
      return this.table;
    }

    try {
      const db = await this.connect();
      const tables = await db.tableNames();

      if (tables.includes(DECISIONS_TABLE_NAME)) {
        this.table = await db.openTable(DECISIONS_TABLE_NAME);
        return this.table;
      }
    } catch {
      // Table doesn't exist
    }

    return null;
  }
}
