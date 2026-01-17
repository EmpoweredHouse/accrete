---
type: adr
number: 6
title: "MCP SDK with Stdio Transport for Claude Code Integration"
status: accepted
date: 2026-01-17
authors:
  - "Karol Wojtaszek"
supersedes:
superseded_by:
tags:
  - mcp
  - claude-code
  - integration
  - transport
---

# ADR-006: MCP SDK with Stdio Transport for Claude Code Integration

## Context

Need to integrate Accrete with Claude Code to provide automatic access to decision records during AI-assisted development. The integration should:
- Work natively with Claude Code's MCP support
- Reuse existing Kuzu and embedding services
- Be simple to configure and secure by default

## Decision

**We will use `@modelcontextprotocol/sdk` (v2.0.0) with stdio transport mode and localhost-only binding.**

The MCP server is implemented in `src/services/mcp/mcp-server.ts` using the official SDK:

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

const server = new McpServer({ name: 'accrete', version: '1.0.0' });
const transport = new StdioServerTransport();
await server.connect(transport);
```

## Alternatives Considered

### HTTP Server Mode
- **Pros**: Familiar REST-like interface, easier debugging
- **Cons**: More complex setup requiring port configuration, security concerns with network exposure, requires authentication layer
- **Why rejected**: Stdio is simpler and more secure for local development tools

### Custom Protocol
- **Pros**: Full control over wire format
- **Cons**: Incompatible with Claude Code's native MCP support, requires custom client integration
- **Why rejected**: No benefit over standard MCP protocol; increases maintenance burden

### Separate accrete-mcp Package
- **Pros**: Smaller core package, independent versioning
- **Cons**: Added distribution complexity, couldn't reuse existing services (Kuzu, embeddings), two packages to maintain
- **Why rejected**: Single integrated package simplifies user experience

## Consequences

### Positive
- Native Claude Code integration via `.mcp.json` configuration
- Single integrated package simplifies installation (`npx accrete mcp start`)
- No network exposure reduces security surface
- Reuses existing Kuzu graph database and embedding services
- Follows industry standard (same SDK as Context7, other MCP servers)

### Negative
- All logging must go to stderr (stdout reserved for protocol messages)
- Server runs as subprocess of Claude Code (lifecycle tied to editor session)
- Debugging requires stderr log inspection

### Neutral
- Requires Claude Code restart to pick up server configuration changes

## Related Decisions

- [ADR-005](./ADR-005-replace-lancedb-with-kuzu-graph-database.md) - Kuzu Graph Database (reused by MCP server)
- [ADR-003](./ADR-003-use-transformersjs-for-local-embeddings.md) - Transformers.js for Local Embeddings (reused for semantic search)
- [ADR-007](./ADR-007-singleton-pattern-for-long-running-mcp-services.md) - Singleton pattern for services
- [ADR-008](./ADR-008-mcp-auto-discovery-via-instructions-field.md) - Auto-discovery via instructions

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
