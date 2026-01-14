---
type: adr
number: 002
title: "Use LanceDB as Local Vector Database for Semantic Indexing"
status: superseded
date: 2025-12-28
authors:
  - "Accrete Team"
supersedes:
superseded_by: ADR-005
tags:
  - vector-database
  - semantic-search
  - embeddings
  - lancedb
---

# ADR-002: Use LanceDB as Local Vector Database for Semantic Indexing

## Context

Accrete needs a vector database to semantically index decision records (`.decisions/**/*.md`) for injecting relevant context into LLM sessions via MCP. This enables users to search decisions by meaning rather than exact keywords.

**Requirements:**
- Must run locally on the user's machine (no cloud dependencies)
- Should be contained within the repository (embedded storage)
- Must integrate natively with the existing Node.js/TypeScript stack
- Must handle growing collections of decision records with acceptable performance
- Should minimize external dependencies for easy installation (`npm install -g accrete`)

**Current State:**
- The initial specification referenced ChromaDB as a potential solution
- Accrete CLI is built with Node.js and TypeScript (per ADR-001)
- Users expect a simple `npm install` experience without additional runtime requirements

## Decision

**We will use LanceDB as the embedded vector database for semantic indexing.**

Key implementation details:
- Install via `npm install @lancedb/lancedb` (native Node.js bindings)
- Store vector index data in `.accrete/lancedb/` directory within the project
- Use LanceDB's serverless/embedded API - no separate server process required
- Index decision record content and metadata as vectors for similarity search

## Consequences

### Positive

- **Pure Node.js Stack**: LanceDB provides native Node.js bindings, eliminating the need for Python runtime. Users can install Accrete with a single `npm install` command.
- **High Performance**: LanceDB uses the Lance columnar format optimized for disk-based vector operations with zero-copy reads, providing fast search even for large repositories.
- **Serverless Architecture**: No background server processes to manage. The database is embedded and opens/closes with the CLI commands.
- **Developer Experience**: Clean, idiomatic JavaScript/TypeScript API instead of bridging to Python or managing inter-process communication.

### Negative

- **Directory Storage**: LanceDB stores data in a directory structure (`.lance` files) rather than a single `.db` file. This is slightly less portable but can be treated as a package.
- **Binary Download**: First installation downloads a native binary for the platform. This is automated but requires network access during initial setup.
- **Younger Ecosystem**: LanceDB has a smaller community compared to ChromaDB, though it is actively developed and well-documented.

### Neutral

- **Rebuild on Clone**: The index directory can be `.gitignore`d (recommended) and rebuilt when cloning. This keeps the repository clean but requires re-indexing on new machines.

## Alternatives Considered

### Alternative 1: ChromaDB

Popular vector database often used with LLM applications.

- **Pros**:
  - Large ecosystem and community
  - Rich feature set and documentation
  - Default choice for many LLM tutorials
- **Cons**:
  - **Requires Python runtime** - significant dependency for a Node.js CLI tool
  - Would require users to have Python installed and configured
  - Interfacing from Node.js adds complexity (subprocess spawning or separate server)
- **Why rejected**: Adding Python as a dependency fundamentally conflicts with the goal of a simple `npm install` experience. The architecture mismatch outweighs the ecosystem benefits.

### Alternative 2: SQLite-vec

SQLite extension for vector similarity search.

- **Pros**:
  - True single-file storage (`.db`)
  - SQLite is ubiquitous and well-understood
  - Easy to manage and commit to repository
- **Cons**:
  - Extension is relatively new with smaller community
  - More manual DX (raw SQL vs. SDK-style API)
  - Less optimized for vector-specific operations
- **Why rejected**: While single-file storage is appealing, LanceDB's purpose-built vector optimization and cleaner API provide better developer experience for this use case.

### Alternative 3: Orama

Pure TypeScript full-text and vector search engine.

- **Pros**:
  - Written in TypeScript - runs everywhere (Node, Edge, Browser)
  - Zero native binary dependencies
  - Excellent for pure JS simplicity
- **Cons**:
  - Primarily in-memory with disk persistence as secondary
  - May not scale as well for larger decision repositories
  - Less mature vector search capabilities
- **Why rejected**: In-memory-first architecture is less suited for persistent local storage. LanceDB's disk-optimized design is more appropriate for decision record indexing.

## Related Decisions

- [ADR-001](./ADR-001-cli-technology-stack.md) - CLI technology stack (Node.js/TypeScript) that this decision aligns with

---

## Validation Checklist

Before submitting this ADR, verify:

- [x] Title is concise and descriptive
- [x] Context explains the "why" clearly
- [x] Decision is stated in active voice
- [x] At least 2 alternatives were considered
- [x] Consequences include both positive and negative
- [x] Related decisions are linked (if applicable)
- [x] YAML frontmatter is complete
- [x] Status is set correctly (proposed/accepted)
