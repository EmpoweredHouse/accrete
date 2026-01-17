/**
 * T021-T026: IndexService implementation
 *
 * Core service for managing the Kuzu graph database index.
 * Phase 4: Migrated from LanceDB to Kuzu for unified graph + vector storage.
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { dirname, join } from 'path';
import type { DecisionNodeInput } from '../../models/decision-node.js';
import type { IndexState } from '../../models/index-state.js';
import { createInitialIndexState, INDEX_STATE_FILE } from '../../models/index-state.js';
import type { Relationship } from '../../models/relationship.js';
import type { EmbeddingService } from '../embedding/embedding-service.js';
import { LocalEmbedder } from '../embedding/local-embedder.js';
import { DocumentProcessor, type IDocumentProcessor } from './document-processor.js';
import { RelationshipExtractor, type IRelationshipExtractor } from '../graph/relationship-extractor.js';
import { KuzuService, type IKuzuService } from '../graph/kuzu-service.js';
import type { DecisionRecord } from '../../models/decision-record.js';

/**
 * T021: IndexService interface (updated for Kuzu)
 */
export interface IIndexService {
  /**
   * Initialize the index (create graph schema if not exists)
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
    relationshipCount: number;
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
   * Get the KuzuService for direct queries
   */
  getKuzuService(): IKuzuService;

  /**
   * Extract and store relationships from all indexed decisions
   * @returns Extracted relationships with dangling reference warnings
   */
  extractRelationships(): Promise<{
    relationships: Relationship[];
    danglingReferences: Relationship[];
  }>;

  /**
   * Close the database connection
   */
  close(): Promise<void>;
}

/**
 * T021-T026: IndexService implementation using Kuzu
 */
export class IndexService implements IIndexService {
  private readonly rootDir: string;
  private readonly statePath: string;
  private readonly embeddingService: EmbeddingService;
  private readonly documentProcessor: IDocumentProcessor;
  private readonly relationshipExtractor: IRelationshipExtractor;
  private readonly kuzuService: IKuzuService;

  private state: IndexState | null = null;

  constructor(
    rootDir: string = process.cwd(),
    embeddingService?: EmbeddingService,
    documentProcessor?: IDocumentProcessor,
    relationshipExtractor?: IRelationshipExtractor,
    kuzuService?: IKuzuService,
  ) {
    this.rootDir = rootDir;
    this.statePath = join(rootDir, INDEX_STATE_FILE);
    this.embeddingService = embeddingService || LocalEmbedder.getInstance();
    this.documentProcessor = documentProcessor || new DocumentProcessor(rootDir);
    this.relationshipExtractor = relationshipExtractor || new RelationshipExtractor();
    // T059: Use singleton instance for performance optimization
    this.kuzuService = kuzuService || KuzuService.getInstance(rootDir);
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
   * T021: Initialize the index using Kuzu
   */
  async initialize(): Promise<{ success: boolean; documentCount: number }> {
    try {
      await this.kuzuService.initialize();
      const state = await this.loadState();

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
   * T022: Index a single document using Kuzu
   */
  async indexDocument(path: string): Promise<{
    success: boolean;
    id: string;
    action: 'created' | 'updated' | 'skipped';
  }> {
    try {
      if (!this.kuzuService.isInitialized()) {
        await this.kuzuService.initialize();
      }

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

      // Create decision node
      const decisionNode: DecisionNodeInput = {
        id: record.id,
        type: record.type,
        title: record.title,
        status: record.status,
        date: record.date,
        content: record.content,
        contentHash,
        vector,
      };

      // T022: Upsert decision node in Kuzu
      await this.kuzuService.upsertDecision(decisionNode);

      // T023: Extract and create relationships for this decision
      const relationships = this.relationshipExtractor.extractFromDecision(record);

      // Delete existing relationships before creating new ones
      await this.kuzuService.deleteRelationships(record.id);

      // Create new relationships (only if target exists)
      for (const rel of relationships) {
        try {
          await this.kuzuService.createRelationship(rel);
        } catch {
          // Target decision may not exist yet - will be created on next full rebuild
        }
      }

      // Update state
      const action = existingDoc ? 'updated' : 'created';
      state.documents[path] = {
        id: record.id,
        contentHash,
        indexedAt: new Date().toISOString(),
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
   * T024: Rebuild entire index with relationships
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
      // Close and reinitialize Kuzu to reset the database
      await this.kuzuService.close();
      await this.kuzuService.initialize();

      // Reset state
      this.state = createInitialIndexState(this.embeddingService.getModelName());

      // Discover all decision records
      const paths = await this.documentProcessor.discover();
      const total = paths.length;

      if (options?.verbose) {
        console.log(`Found ${total} decision records to index`);
      }

      // First pass: Index all documents (nodes only)
      const records = [];
      for (let i = 0; i < paths.length; i++) {
        const path = paths[i];

        try {
          const record = await this.documentProcessor.parse(path);
          const absolutePath = path.startsWith('/') ? path : join(this.rootDir, path);
          const content = await readFile(absolutePath, 'utf-8');
          const contentHash = this.documentProcessor.hash(content);

          // Generate embedding
          const textToEmbed = `${record.title}\n\n${record.content}`;
          const vector = await this.embeddingService.embed(textToEmbed);

          // Create decision node
          const decisionNode: DecisionNodeInput = {
            id: record.id,
            type: record.type,
            title: record.title,
            status: record.status,
            date: record.date,
            content: record.content,
            contentHash,
            vector,
          };

          await this.kuzuService.upsertDecision(decisionNode);

          // Update state
          this.state!.documents[path] = {
            id: record.id,
            contentHash,
            indexedAt: new Date().toISOString(),
          };

          records.push(record);
          indexed++;
        } catch (error) {
          if (options?.verbose) {
            console.error(`Failed to index ${path}:`, error);
          }
          failed++;
        }

        if (options?.onProgress) {
          options.onProgress(i + 1, total);
        }
      }

      // T024: Second pass: Create all relationships now that all nodes exist
      if (options?.verbose) {
        console.log('Creating relationships...');
      }

      const { relationships, danglingReferences } =
        await this.createRelationshipsForRecords(records);

      if (options?.verbose && danglingReferences.length > 0) {
        console.warn(`Found ${danglingReferences.length} dangling reference(s)`);
      }

      // Update state
      this.state!.documentCount = Object.keys(this.state!.documents).length;
      this.state!.lastRebuild = new Date().toISOString();
      this.state!.lastSync = new Date().toISOString();
      await this.saveState();

      const duration = Date.now() - startTime;

      if (options?.verbose) {
        console.log(`Indexed ${indexed} documents with ${relationships.length} relationships`);
      }

      return { success: true, indexed, failed, duration };
    } catch (error) {
      console.error('Failed to rebuild index:', error);
      const duration = Date.now() - startTime;
      return { success: false, indexed, failed, duration };
    }
  }

  /**
   * Create relationships for a set of decision records
   */
  private async createRelationshipsForRecords(records: DecisionRecord[]): Promise<{
    relationships: Relationship[];
    danglingReferences: Relationship[];
  }> {
    const allRelationships = this.relationshipExtractor.extractAll(records);
    const knownIds = new Set(records.map(r => r.id));
    const danglingReferences = this.relationshipExtractor.findDanglingReferences(
      allRelationships,
      knownIds
    );

    // Create only valid relationships (both nodes exist)
    const validRelationships = allRelationships.filter(
      rel => knownIds.has(rel.from) && knownIds.has(rel.to)
    );

    for (const rel of validRelationships) {
      try {
        await this.kuzuService.createRelationship(rel);
      } catch (error) {
        // Log but continue with other relationships
        console.warn(`Failed to create relationship ${rel.from} -> ${rel.to}:`, error);
      }
    }

    return { relationships: validRelationships, danglingReferences };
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
      if (!this.kuzuService.isInitialized()) {
        await this.kuzuService.initialize();
      }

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
   * T025: Get index status with Kuzu stats
   */
  async status(): Promise<{
    initialized: boolean;
    documentCount: number;
    relationshipCount: number;
    lastSync: string | null;
    embeddingModel: string;
    healthy: boolean;
  }> {
    try {
      const state = await this.loadState();

      // Try to initialize connection if not already initialized
      // This ensures we detect existing databases on disk
      if (!this.kuzuService.isInitialized()) {
        try {
          await this.kuzuService.initialize();
        } catch {
          // Initialization failed, database doesn't exist or is corrupted
        }
      }

      const initialized = this.kuzuService.isInitialized();

      let relationshipCount = 0;
      if (initialized) {
        relationshipCount = await this.kuzuService.getRelationshipCount();
      }

      return {
        initialized,
        documentCount: state.documentCount,
        relationshipCount,
        lastSync: state.lastSync || null,
        embeddingModel: state.embeddingModel,
        healthy: initialized,
      };
    } catch {
      return {
        initialized: false,
        documentCount: 0,
        relationshipCount: 0,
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

      // Delete relationships first
      if (this.kuzuService.isInitialized()) {
        await this.kuzuService.deleteRelationships(docState.id);
        // Note: We don't delete the node itself to maintain referential integrity
        // The node can be deleted when we implement a proper cleanup command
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
   * Get the KuzuService for direct queries
   */
  getKuzuService(): IKuzuService {
    return this.kuzuService;
  }

  /**
   * Extract relationships from all indexed decisions
   */
  async extractRelationships(): Promise<{
    relationships: Relationship[];
    danglingReferences: Relationship[];
  }> {
    // Discover and parse all decision files
    const paths = await this.documentProcessor.discover();
    const decisions = await Promise.all(
      paths.map(path => this.documentProcessor.parse(path).catch(() => null))
    );

    // Filter out failed parses
    const validDecisions = decisions.filter(d => d !== null);

    // Build set of known decision IDs
    const knownIds = new Set(validDecisions.map(d => d.id));

    // Extract all relationships
    const relationships = this.relationshipExtractor.extractAll(validDecisions);

    // Find dangling references
    const danglingReferences = this.relationshipExtractor.findDanglingReferences(
      relationships,
      knownIds
    );

    // Log warnings for dangling references
    if (danglingReferences.length > 0) {
      console.warn(`Found ${danglingReferences.length} dangling reference(s):`);
      for (const ref of danglingReferences) {
        console.warn(`  ${ref.from} -> ${ref.to} (${ref.type})`);
      }
    }

    return { relationships, danglingReferences };
  }

  /**
   * Close the database connection
   */
  async close(): Promise<void> {
    await this.kuzuService.close();
  }
}
