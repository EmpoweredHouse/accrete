---
type: adr
number: 8
title: "MCP Auto-Discovery via Instructions Field"
status: accepted
date: 2026-01-17
authors:
  - "Karol Wojtaszek"
supersedes:
superseded_by:
tags:
  - mcp
  - claude-code
  - auto-discovery
  - context7
---

# ADR-008: MCP Auto-Discovery via Instructions Field

## Context

Claude Code needs to know *when* to automatically use Accrete tools without explicit user commands. Without guidance, Claude wouldn't proactively check decision records when:
- Discussing architecture or technology choices
- Before implementing significant features
- When prior decisions would inform current work

This is the same problem Context7 solved for automatic documentation lookups.

## Decision

**We will use the MCP SDK's `ServerOptions.instructions` field to inject behavioral hints into Claude's system prompt, enabling automatic tool activation.**

### Pattern Source

This pattern was learned from Context7 MCP server, which uses the same mechanism.

### Implementation

```typescript
this.server = new McpServer(
  { name: 'accrete', version: '1.0.0' },
  {
    instructions: `Use this server to access project decision records (ADRs, PDRs, SDRs)...

**Auto-use this server when:**
- Making architectural or technology decisions
- Before implementing significant features or changes
- When past context about project decisions would inform current work
- Discussing system design, patterns, or trade-offs

**Available tools:**
- accrete_query: Semantic search across all decisions
- accrete_context: Get contextual summary for a topic
- accrete_get_decision: Retrieve specific decision by ID
- accrete_list_decisions: Browse decisions with filtering
- accrete_create_decision: Record new decisions from conversation`
  }
);
```

## Alternatives Considered

### Rely on Tool Descriptions Only
- **Pros**: Simpler, no additional configuration
- **Cons**: Tool descriptions explain *what* tools do, not *when* to use them
- **Why rejected**: Claude wouldn't proactively check decisions without explicit trigger guidance

### Custom System Prompt Injection
- **Pros**: Full control over prompt content
- **Cons**: No standard mechanism outside MCP protocol, requires Claude Code modifications
- **Why rejected**: MCP instructions is the standard, supported mechanism

### Documentation-Only Approach
- **Pros**: No code changes needed
- **Cons**: Users must manually invoke tools, defeats purpose of automatic context
- **Why rejected**: Friction defeats value proposition of compound knowledge

## Consequences

### Positive
- Claude proactively queries decision records during relevant discussions
- No user action required to access prior decisions
- Consistent with industry pattern (Context7, other MCP servers)
- Instructions injected automatically by Claude Code

### Negative
- Instructions must be concise (contributes to system prompt length)
- Tool descriptions should complement (not duplicate) instructions
- Relies on Claude Code's MCP instruction injection mechanism

### Neutral
- Behavior can't be customized per-project (instructions are compiled into server)

## Verification

When Claude Code starts with Accrete MCP server configured:
1. System prompt includes "MCP Server Instructions" section
2. Accrete instructions appear alongside other MCP servers (e.g., Context7)
3. Claude automatically uses `accrete_context` or `accrete_query` when discussing architecture

## Related Decisions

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
