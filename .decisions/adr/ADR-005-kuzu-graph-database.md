---
type: adr
number: 005
title: "Replace LanceDB with Kuzu Graph Database"
status: accepted
date: 2025-01-12
authors:
  - "Accrete Team"
supersedes: ADR-002
superseded_by:
tags:
  - graph-database
  - vector-database
  - semantic-search
  - kuzu
  - relationships
---

# ADR-005: Replace LanceDB with Kuzu Graph Database

## Context

Accrete's decision record system needs to track relationships between decisions, not just semantic similarity. The current LanceDB implementation (ADR-002) provides excellent vector search but cannot efficiently answer relationship queries like:

- "What decisions depend on ADR-001?"
- "What is the chain of decisions that led to this architecture choice?"
- "If we deprecate this decision, what else is impacted?"

**Scale Requirements:**
- Expected growth: ~50 decisions/week with 7-engineer team
- Year 1: ~2,600 decisions
- Year 2: ~5,200 decisions
- Year 3: ~7,800 decisions

At this scale, in-memory relationship traversal becomes problematic (>1000 nodes), and graph queries become essential for navigation.

**Relationship Types in Decision Records:**
- `supersedes` / `superseded_by` - lifecycle transitions (explicit in frontmatter)
- `references` - decisions that cite other decisions (in markdown links)
- `relates_to` - thematic connections (in "Related Decisions" section)
- `enables` - hierarchical flow: SDR -> PDR -> ADR (strategy enables product enables architecture)

**Current Limitations:**
- Relationships exist in markdown but are not extracted or indexed
- No graph traversal capability for impact analysis
- Cannot answer multi-hop queries ("What ADRs were driven by SDR-001?")

## Decision

**We will replace LanceDB with Kuzu as a unified graph + vector database.**

Key implementation details:
- Install via `npm install kuzu` (native Node.js bindings)
- Store graph data in `.kuzu/` directory within the project
- Use Kuzu's embedded API - no separate server process required
- Model decisions as nodes with typed relationship edges
- Use Kuzu's built-in vector index for semantic search (replaces LanceDB)
- Extract relationships from markdown during indexing

**Schema Design:**
```cypher
-- Node table for decisions
CREATE NODE TABLE Decision (
  id STRING PRIMARY KEY,
  type STRING,           -- adr, pdr, sdr
  title STRING,
  status STRING,
  date DATE,
  content STRING,
  content_hash STRING,
  vector FLOAT[384],     -- embedding for semantic search
  indexed_at TIMESTAMP
);

-- Relationship tables
CREATE REL TABLE SUPERSEDES (FROM Decision TO Decision);
CREATE REL TABLE REFERENCES (FROM Decision TO Decision);
CREATE REL TABLE RELATES_TO (FROM Decision TO Decision);
CREATE REL TABLE ENABLES (FROM Decision TO Decision);

-- Vector index for semantic search
CREATE VECTOR INDEX decision_semantic ON Decision(vector);
```

## Consequences

### Positive

- **Unified Database**: Single database handles both vector search AND graph traversal. No sync complexity between two systems.
- **Impact Analysis**: Can answer "What depends on this decision?" with a single Cypher query traversing the relationship graph.
- **Decision Chains**: Can reconstruct the full history of decisions that led to any architectural choice.
- **Multi-hop Queries**: Native support for queries like "Find all ADRs enabled by SDR-001" spanning multiple relationship types.
- **Scale-Ready**: Kuzu handles millions of nodes/edges, well beyond projected 10,000+ decisions.
- **Hybrid Queries**: Can combine semantic search with graph traversal in single queries.

### Negative

- **Migration Effort**: ~2 weeks to replace LanceDB infrastructure and migrate existing indexes.
- **New Query Language**: Team needs to learn Cypher for graph queries (though it's industry standard).
- **Larger Binary**: Kuzu's native binary is larger than LanceDB's.
- **Relationship Extraction**: Need to build markdown parsing to extract relationships from decision content.

### Neutral

- **Same Embedding Model**: Continue using Transformers.js (ADR-003) for generating embeddings - only the storage layer changes.
- **Similar Storage Pattern**: Like LanceDB, Kuzu stores data in a directory that can be `.gitignore`d and rebuilt.

## Alternatives Considered

### Alternative 1: Enhanced LanceDB with Application-Layer Traversal

Keep LanceDB for vectors, add relationship metadata to records, implement graph traversal in application code.

- **Pros**:
  - No migration effort
  - Simpler stack (single-purpose DB)
  - Works for smaller scale
- **Cons**:
  - In-memory traversal won't scale past ~1,000 decisions
  - Complex application code for graph algorithms
  - No native multi-hop query optimization
- **Why rejected**: At 2,600+ decisions/year, in-memory traversal becomes a bottleneck. Kuzu's native graph engine is the right tool.

### Alternative 2: LanceDB + Kuzu (Dual Database)

Keep LanceDB for vectors, add Kuzu for relationships, sync between them.

- **Pros**:
  - Keep proven vector search
  - Add graph capabilities incrementally
- **Cons**:
  - Two databases to maintain and sync
  - Complexity of keeping data consistent
  - Cannot do hybrid queries efficiently
- **Why rejected**: Kuzu has built-in vector search, so dual databases adds complexity without benefit.

### Alternative 3: Neo4j

Industry-standard graph database with vector search.

- **Pros**:
  - Mature ecosystem
  - Excellent tooling and visualization
  - Large community
- **Cons**:
  - **Requires server process** - not embedded
  - Heavier resource footprint
  - More complex deployment
- **Why rejected**: Accrete requires embedded operation for simple `npm install` experience. Neo4j's server requirement conflicts with local-first design.

### Alternative 4: FalkorDB

Graph database optimized for GraphRAG with vector support.

- **Pros**:
  - Designed for LLM/RAG use cases
  - GraphBLAS performance
- **Cons**:
  - **Limited Node.js support** (Python-first)
  - Not truly embedded (requires server)
  - Smaller community
- **Why rejected**: Node.js bindings are not mature enough for production use in a TypeScript CLI.

## Related Decisions

- [ADR-001](./ADR-001-cli-technology-stack.md) - CLI technology stack (Node.js/TypeScript) that Kuzu aligns with
- [ADR-002](./ADR-002-lancedb-vector-database.md) - Previous vector database decision (superseded by this ADR)
- [ADR-003](./ADR-003-transformers-js-local-embeddings.md) - Embedding model (unchanged, used with Kuzu)
- [ADR-004](./ADR-004-l2-distance-similarity-conversion.md) - Distance conversion (may need adjustment for Kuzu's similarity functions)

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
