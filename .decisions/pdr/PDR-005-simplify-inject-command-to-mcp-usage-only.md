---
type: pdr
number: 5
title: "Simplify inject command to MCP usage only"
status: accepted
date: 2026-01-18
authors:
  - "Claude Code"
supersedes:
superseded_by:
tags:
  - inject
  - mcp
  - claude-commands
---

# PDR-005: Simplify inject command to MCP usage only

## Product Context

The `/accrete.inject` command was designed to inject decision summaries into CLAUDE.md so AI assistants have project context. However, this creates redundancy:

1. **MCP server already provides dynamic context** - Claude Code receives decision context via MCP tools (`accrete_query`, `accrete_context`, `accrete_list_decisions`, `accrete_get_decision`)
2. **MCP instructions field** - The MCP server's `instructions` field already tells Claude Code when and how to query decisions
3. **Static summaries become stale** - Injected summaries can get out of sync with actual decision content
4. **Token waste** - Summaries take up context even when not relevant to the current task

The original inject command was ~360 lines with hash tracking, state management, and filtering options - complexity that provides little value given MCP's dynamic capabilities.

## Decision

**We will simplify `/accrete.inject` to inject only MCP usage instructions and decision counts, not decision summaries.**

The command will:
- Inject a brief section explaining available MCP tools
- Include decision counts by type (e.g., "8 ADRs, 5 PDRs, 2 SDRs")
- Serve human readers of CLAUDE.md who may not know about MCP tools

The command will NOT:
- Parse full decision content
- Extract and inject summaries
- Track content hashes for change detection
- Maintain injection state files

## User Impact

### Target Users

- Primary: **Human developers** reading CLAUDE.md to understand project context
- Secondary: **AI assistants** without MCP access (rare edge case)

### Experience Changes

- **Before**: Complex command with `--status`, `--type`, `--include-proposed`, `--all` flags; injected full decision summaries; tracked state in `.accrete/injection-state.yml`
- **After**: Simple command with optional `--force` flag; injects MCP usage instructions with counts only
- **Transition**: Existing injected sections will be replaced on next run with `--force`

### Migration Path

1. Run `/accrete.inject --force` to replace old summary-based section
2. Old injection state file (`.accrete/injection-state.yml`) can be deleted
3. No other changes needed - MCP provides the dynamic context

## Success Metrics

| Metric | Before | After | Notes |
|--------|--------|-------|-------|
| Command complexity | ~360 lines | ~140 lines | 60% reduction |
| Flags required | 4 | 1 | Simpler UX |
| State files | 1 | 0 | No tracking needed |
| Context freshness | Can be stale | Always current via MCP | Key improvement |

## Alternatives Considered

### Alternative 1: Keep full injection with summaries

Keep the original design that injects decision summaries into CLAUDE.md.

- **Pros**:
  - Works without MCP configured
  - Visible in git diffs when decisions change
- **Cons**:
  - Redundant with MCP dynamic context
  - Summaries can become stale
  - Complex state management
  - Wastes tokens on irrelevant context
- **Why rejected**: MCP provides better dynamic context; complexity not justified

### Alternative 2: Remove inject command entirely

Since MCP handles context, remove the inject command completely.

- **Pros**:
  - Simplest solution
  - No maintenance burden
- **Cons**:
  - Human readers of CLAUDE.md won't know about MCP tools
  - Loses visibility into available decision counts
- **Why rejected**: Still valuable to inform humans about MCP tools

## Related Decisions

- [PDR-003](./PDR-003-mcp-integration-as-primary-ai-assistant-interface.md) - MCP as primary AI interface (makes inject redundant for AI context)
- [ADR-008](../adr/ADR-008-mcp-auto-discovery-via-instructions-field.md) - MCP auto-discovery via instructions field
