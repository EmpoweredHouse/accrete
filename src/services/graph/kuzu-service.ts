/**
 * KuzuService - Graph database connection and schema management
 *
 * Provides connection management, schema initialization, and basic
 * CRUD operations for the Kuzu graph database.
 */

import { join, dirname } from 'path';
import { mkdir } from 'fs/promises';
import type { DecisionNodeInput, DecisionNode } from '../../models/decision-node.js';
import type { Relationship } from '../../models/relationship.js';

// Kuzu types (dynamic import to handle native bindings)
type KuzuDatabase = {
  close(): void;
};
type KuzuPreparedStatement = {
  isSuccess(): boolean;
  getErrorMessage(): string;
};
type KuzuConnection = {
  query(cypher: string): Promise<KuzuQueryResult>;
  prepare(statement: string): Promise<KuzuPreparedStatement>;
  execute(preparedStatement: KuzuPreparedStatement, params?: Record<string, unknown>): Promise<KuzuQueryResult>;
  close(): void;
};
type KuzuQueryResult = {
  getAll(): Promise<Record<string, unknown>[]>;
  hasNext(): boolean;
  getNext(): Record<string, unknown>;
  close(): void;
};

/**
 * Interface for KuzuService operations
 */
export interface IKuzuService {
  /** Initialize database connection and schema */
  initialize(): Promise<void>;

  /** Close database connection */
  close(): Promise<void>;

  /** Check if database is initialized */
  isInitialized(): boolean;

  /** Upsert a decision node */
  upsertDecision(node: DecisionNodeInput): Promise<void>;

  /** Create a relationship between decisions */
  createRelationship(relationship: Relationship): Promise<void>;

  /** Delete all relationships for a decision (before re-indexing) */
  deleteRelationships(decisionId: string): Promise<void>;

  /** Get a decision by ID */
  getDecision(id: string): Promise<DecisionNode | null>;

  /** Get all decisions */
  getAllDecisions(): Promise<DecisionNode[]>;

  /** Get decision count */
  getDecisionCount(): Promise<number>;

  /** Get relationship count */
  getRelationshipCount(): Promise<number>;

  /** Execute a raw Cypher query */
  query<T = Record<string, unknown>>(cypher: string, params?: Record<string, unknown>): Promise<T[]>;
}

/**
 * KuzuService implementation
 *
 * T059: Implements singleton pattern per root directory to avoid
 * repeated database connections across MCP tool calls.
 */
export class KuzuService implements IKuzuService {
  private static instances: Map<string, KuzuService> = new Map();

  private db: KuzuDatabase | null = null;
  private conn: KuzuConnection | null = null;
  private readonly dbPath: string;
  private initialized = false;

  /**
   * T059: Get singleton instance for a given root directory.
   * Reuses database connections across multiple service calls.
   */
  static getInstance(rootDir: string = process.cwd()): KuzuService {
    const normalizedPath = rootDir.replace(/\/$/, ''); // Remove trailing slash
    if (!KuzuService.instances.has(normalizedPath)) {
      KuzuService.instances.set(normalizedPath, new KuzuService(normalizedPath));
    }
    return KuzuService.instances.get(normalizedPath)!;
  }

  /**
   * T059: Reset singleton instance (for testing or cleanup)
   */
  static resetInstance(rootDir?: string): void {
    void KuzuService.shutdown(rootDir);
  }

  /**
   * T059: Force-close singleton instance(s) and wait for completion.
   * Useful for short-lived CLI commands that need deterministic native teardown.
   */
  static async shutdown(rootDir?: string): Promise<void> {
    if (rootDir) {
      const normalizedPath = rootDir.replace(/\/$/, '');
      const instance = KuzuService.instances.get(normalizedPath);
      if (!instance) {
        return;
      }

      KuzuService.instances.delete(normalizedPath);
      await instance.forceClose();
      return;
    }

    const instances = Array.from(KuzuService.instances.values());
    KuzuService.instances.clear();
    await Promise.allSettled(instances.map(instance => instance.forceClose()));
  }

  constructor(rootDir: string = process.cwd()) {
    this.dbPath = join(rootDir, '.kuzu', 'accrete.db');
  }

  /**
   * T006: Initialize database connection
   * T007: Create Decision node table
   * T008: Create relationship tables
   * T009: Create vector index
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    // Ensure database directory exists
    await mkdir(dirname(this.dbPath), { recursive: true });

    // Dynamic import for Kuzu (handles native bindings)
    const kuzu = await import('kuzu');

    // Create database and connection
    this.db = new kuzu.default.Database(this.dbPath);
    this.conn = new kuzu.default.Connection(this.db) as unknown as KuzuConnection;

    // Initialize schema
    await this.initializeSchema();

    this.initialized = true;
  }

  /**
   * Initialize database schema (tables and indexes)
   */
  private async initializeSchema(): Promise<void> {
    if (!this.conn) {
      throw new Error('Database connection not established');
    }

    // T007: Create Decision node table
    // Check if table exists first
    try {
      await this.conn.query('MATCH (d:Decision) RETURN d LIMIT 1');
    } catch {
      // Table doesn't exist, create it
      await this.conn.query(`
        CREATE NODE TABLE Decision (
          id STRING PRIMARY KEY,
          type STRING,
          title STRING,
          status STRING,
          date STRING,
          content STRING,
          contentHash STRING,
          vector DOUBLE[384],
          indexedAt STRING
        )
      `);
    }

    // T008: Create relationship tables
    const relTables = ['SUPERSEDES', 'REFERENCES', 'RELATES_TO', 'ENABLES'];
    for (const relType of relTables) {
      try {
        // Check if relationship table exists
        await this.conn.query(`MATCH ()-[r:${relType}]->() RETURN r LIMIT 1`);
      } catch {
        // Relationship table doesn't exist, create it
        if (relType === 'REFERENCES') {
          // REFERENCES has source property
          await this.conn.query(`
            CREATE REL TABLE ${relType} (
              FROM Decision TO Decision,
              source STRING
            )
          `);
        } else {
          await this.conn.query(`
            CREATE REL TABLE ${relType} (
              FROM Decision TO Decision
            )
          `);
        }
      }
    }

    // T009: Create vector index for semantic search
    // Note: Kuzu's vector index syntax may vary by version
    // For now, we'll handle vector search in queries
  }

  /**
   * Close database connection
   *
   * T059: For singleton instances, this is a no-op to keep connections alive
   * across multiple tool calls. Use resetInstance() to force close.
   */
  async close(): Promise<void> {
    // Check if this instance is in the singleton map - if so, don't close
    for (const instance of KuzuService.instances.values()) {
      if (instance === this) {
        // This is a singleton instance - keep it alive
        return;
      }
    }

    // Not a singleton - actually close
    await this.forceClose();
  }

  /**
   * Force close the database connection (used by resetInstance)
   * @internal
   */
  async forceClose(): Promise<void> {
    // Close connection first (it depends on database)
    if (this.conn) {
      try {
        await this.conn.close();
      } catch {
        // Ignore close errors
      }
      this.conn = null;
    }
    // Then close database
    if (this.db) {
      try {
        await this.db.close();
      } catch {
        // Ignore close errors
      }
      this.db = null;
    }
    this.initialized = false;
  }

  /**
   * Check if database is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Execute a parameterized query using prepare/execute pattern
   */
  private async executeQuery(
    cypher: string,
    params?: Record<string, unknown>
  ): Promise<KuzuQueryResult> {
    if (!this.conn) {
      throw new Error('Database not initialized');
    }

    if (!params || Object.keys(params).length === 0) {
      return this.conn.query(cypher);
    }

    const preparedStmt = await this.conn.prepare(cypher);
    if (!preparedStmt.isSuccess()) {
      throw new Error(`Failed to prepare query: ${preparedStmt.getErrorMessage()}`);
    }
    return this.conn.execute(preparedStmt, params);
  }

  /**
   * Upsert a decision node (create or update)
   */
  async upsertDecision(node: DecisionNodeInput): Promise<void> {
    if (!this.conn) {
      throw new Error('Database not initialized');
    }

    const indexedAt = new Date().toISOString();

    // Check if decision exists
    const existing = await this.getDecision(node.id);

    if (existing) {
      // Update existing decision
      await this.executeQuery(`
        MATCH (d:Decision {id: $id})
        SET d.type = $type,
            d.title = $title,
            d.status = $status,
            d.date = $date,
            d.content = $content,
            d.contentHash = $contentHash,
            d.vector = $vector,
            d.indexedAt = $indexedAt
      `, {
        id: node.id,
        type: node.type,
        title: node.title,
        status: node.status,
        date: node.date,
        content: node.content,
        contentHash: node.contentHash,
        vector: node.vector,
        indexedAt,
      });
    } else {
      // Create new decision
      await this.executeQuery(`
        CREATE (d:Decision {
          id: $id,
          type: $type,
          title: $title,
          status: $status,
          date: $date,
          content: $content,
          contentHash: $contentHash,
          vector: $vector,
          indexedAt: $indexedAt
        })
      `, {
        id: node.id,
        type: node.type,
        title: node.title,
        status: node.status,
        date: node.date,
        content: node.content,
        contentHash: node.contentHash,
        vector: node.vector,
        indexedAt,
      });
    }
  }

  /**
   * Create a relationship between decisions
   */
  async createRelationship(relationship: Relationship): Promise<void> {
    if (!this.conn) {
      throw new Error('Database not initialized');
    }

    const { type, from, to, source } = relationship;

    // Build relationship creation query based on type
    if (type === 'REFERENCES' && source) {
      await this.executeQuery(`
        MATCH (a:Decision {id: $from}), (b:Decision {id: $to})
        CREATE (a)-[:REFERENCES {source: $source}]->(b)
      `, { from, to, source });
    } else {
      await this.executeQuery(`
        MATCH (a:Decision {id: $from}), (b:Decision {id: $to})
        CREATE (a)-[:${type}]->(b)
      `, { from, to });
    }
  }

  /**
   * Delete all relationships for a decision (before re-indexing)
   */
  async deleteRelationships(decisionId: string): Promise<void> {
    if (!this.conn) {
      throw new Error('Database not initialized');
    }

    // Delete outgoing relationships
    await this.executeQuery(`
      MATCH (d:Decision {id: $id})-[r]->()
      DELETE r
    `, { id: decisionId });

    // Delete incoming relationships
    await this.executeQuery(`
      MATCH ()-[r]->(d:Decision {id: $id})
      DELETE r
    `, { id: decisionId });
  }

  /**
   * Get a decision by ID
   */
  async getDecision(id: string): Promise<DecisionNode | null> {
    if (!this.conn) {
      throw new Error('Database not initialized');
    }

    const result = await this.executeQuery(`
      MATCH (d:Decision {id: $id})
      RETURN d.id AS id, d.type AS type, d.title AS title, d.status AS status,
             d.date AS date, d.content AS content, d.contentHash AS contentHash,
             d.vector AS vector, d.indexedAt AS indexedAt
    `, { id });

    const rows = await result.getAll();
    if (rows.length === 0) {
      return null;
    }

    const row = rows[0];
    return {
      id: row.id as string,
      type: row.type as string,
      title: row.title as string,
      status: row.status as string,
      date: row.date as string,
      content: row.content as string,
      contentHash: row.contentHash as string,
      vector: row.vector as number[] | null,
      indexedAt: row.indexedAt as string,
    } as DecisionNode;
  }

  /**
   * Get all decisions
   */
  async getAllDecisions(): Promise<DecisionNode[]> {
    if (!this.conn) {
      throw new Error('Database not initialized');
    }

    const result = await this.conn.query(`
      MATCH (d:Decision)
      RETURN d.id AS id, d.type AS type, d.title AS title, d.status AS status,
             d.date AS date, d.content AS content, d.contentHash AS contentHash,
             d.vector AS vector, d.indexedAt AS indexedAt
      ORDER BY d.id
    `);

    const rows = await result.getAll();
    return rows.map(row => ({
      id: row.id as string,
      type: row.type as string,
      title: row.title as string,
      status: row.status as string,
      date: row.date as string,
      content: row.content as string,
      contentHash: row.contentHash as string,
      vector: row.vector as number[] | null,
      indexedAt: row.indexedAt as string,
    } as DecisionNode));
  }

  /**
   * Get decision count
   */
  async getDecisionCount(): Promise<number> {
    if (!this.conn) {
      throw new Error('Database not initialized');
    }

    const result = await this.conn.query('MATCH (d:Decision) RETURN count(d) AS count');
    const rows = await result.getAll();
    return Number(rows[0]?.count ?? 0);
  }

  /**
   * Get relationship count
   */
  async getRelationshipCount(): Promise<number> {
    if (!this.conn) {
      throw new Error('Database not initialized');
    }

    // Count all relationship types
    let total = 0;
    const relTypes = ['SUPERSEDES', 'REFERENCES', 'RELATES_TO', 'ENABLES'];

    for (const relType of relTypes) {
      try {
        const result = await this.conn.query(`
          MATCH ()-[r:${relType}]->() RETURN count(r) AS count
        `);
        const rows = await result.getAll();
        total += Number(rows[0]?.count ?? 0);
      } catch {
        // Table might not exist yet
      }
    }

    return total;
  }

  /**
   * Execute a raw Cypher query
   */
  async query<T = Record<string, unknown>>(
    cypher: string,
    params?: Record<string, unknown>
  ): Promise<T[]> {
    const result = await this.executeQuery(cypher, params);
    return await result.getAll() as T[];
  }
}
