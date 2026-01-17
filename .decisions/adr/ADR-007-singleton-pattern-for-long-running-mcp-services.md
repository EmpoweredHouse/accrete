---
type: adr
number: 7
title: "Singleton Pattern for Long-Running MCP Services"
status: accepted
date: 2026-01-17
authors:
  - "Karol Wojtaszek"
supersedes:
superseded_by:
tags:
  - mcp
  - performance
  - singleton
  - kuzu
---

# ADR-007: Singleton Pattern for Long-Running MCP Services

## Context

MCP tools create `IndexService`/`KuzuService` instances per invocation. In long-running MCP sessions (8+ hours typical for development), this could cause:
- Resource leaks from unclosed database connections
- Performance degradation from repeated connection setup (~500ms overhead per query)
- Memory growth from accumulating service instances

The `LocalEmbedder` already implements a singleton pattern successfully.

## Decision

**We will implement a singleton pattern for `KuzuService` and continue using the existing `LocalEmbedder` singleton for database connections and embedding model in MCP tool execution.**

### KuzuService Singleton Implementation

```typescript
private static instances: Map<string, KuzuService> = new Map();

static getInstance(rootDir: string = process.cwd()): KuzuService {
  const normalizedPath = rootDir.replace(/\/$/, '');
  if (!KuzuService.instances.has(normalizedPath)) {
    KuzuService.instances.set(normalizedPath, new KuzuService(normalizedPath));
  }
  return KuzuService.instances.get(normalizedPath)!;
}
```

### Connection Lifecycle

- `close()` becomes no-op for singleton instances (connection stays open)
- `forceClose()` available for testing and graceful shutdown
- `resetInstance()` for test isolation

## Alternatives Considered

### Connection Pooling
- **Pros**: Standard database pattern, handles concurrent access
- **Cons**: Overkill for single-user local tool, added complexity
- **Why rejected**: Kuzu is an embedded database (not client-server); pooling adds no benefit

### Per-Request Connections
- **Pros**: Simple lifecycle, automatic cleanup
- **Cons**: Resource waste (~500ms per connection), potential memory leaks from improperly closed connections
- **Why rejected**: Unacceptable performance overhead in long MCP sessions

## Consequences

### Positive
- Faster query execution (no connection overhead after first query)
- Reduced memory usage in long sessions
- Consistent with `LocalEmbedder` pattern already in codebase
- Kuzu connection reused across all tool invocations

### Negative
- Tests must use `resetInstance()` for isolation
- Graceful shutdown must explicitly call `forceClose()`
- Slightly more complex lifecycle management

### Neutral
- Instance map keyed by directory path (supports multiple projects)

## Related Decisions

- [ADR-005](./ADR-005-replace-lancedb-with-kuzu-graph-database.md) - Kuzu Graph Database
- [ADR-006](./ADR-006-mcp-sdk-with-stdio-transport-for-claude-code-integration.md) - MCP SDK with Stdio Transport

---

## Validation Checklist

- [x] Title is concise and descriptive
- [x] Context explains the "why" clearly
- [x] Decision is stated in active voice
- [x] At least 2 alternatives were considered
- [x] Consequences include both positive and negative
- [x] Related decisions are linked
- [x] YAML frontmatter is complete
- [x] Status is set correctly (accepted)
