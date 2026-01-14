/**
 * Type declarations for kuzu module
 *
 * Kuzu is an embedded graph database with native Node.js bindings.
 * These declarations cover the subset of API used by accrete.
 */

declare module 'kuzu' {
  export interface QueryResult {
    getAll(): Promise<Record<string, unknown>[]>;
    hasNext(): boolean;
    getNext(): Record<string, unknown>;
    close(): void;
  }

  export class Database {
    constructor(path: string);
    close(): void;
  }

  export class Connection {
    constructor(database: Database);
    query(cypher: string, params?: Record<string, unknown>): Promise<QueryResult>;
    close(): void;
  }

  const kuzu: {
    Database: typeof Database;
    Connection: typeof Connection;
  };

  export default kuzu;
}
