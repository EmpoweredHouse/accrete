---
type: pdr
number: 3
title: "MCP Integration as Primary AI Assistant Interface"
status: accepted
date: 2026-01-17
authors:
  - "Karol Wojtaszek"
supersedes:
superseded_by:
tags:
  - mcp
  - product
  - ux
  - ai-assistant
  - claude-code
---

# PDR-003: MCP Integration as Primary AI Assistant Interface

## Product Context

Developers using AI assistants like Claude Code work in continuous sessions that span 8+ hours. They need seamless access to project context—architecture decisions, design patterns, prior choices—without breaking their flow.

The original Accrete design assumed CLI as the primary interface (commands like `accrete query`, `accrete inject`). However, watching developers work revealed a mismatch:

- **Interruption Cost**: Switching to terminal, running commands, copying results back disrupts thinking
- **Context Timing**: Developers don't know when they need prior decisions until mid-conversation
- **Discovery Gap**: CLI requires knowing what to search for; developers often don't know what they don't know

Context7 demonstrated a successful pattern: MCP servers that automatically inject relevant documentation into AI conversations without user intervention.

## Decision

**We will position MCP integration as the primary interface for AI-assisted development, with CLI as secondary for maintenance and batch operations.**

### Product Direction

- **Primary Experience**: Claude Code users get automatic decision context during natural conversation
- **Secondary Experience**: CLI for indexing, maintenance, and non-AI workflows
- **Distribution**: Single `npx accrete mcp start` command, no separate package

### Target User Segment

Developers using Claude Code (or compatible AI assistants) for day-to-day development work, particularly those working on:
- Established projects with accumulated decisions
- Team environments where knowledge transfer matters
- Complex systems requiring architectural awareness

### Expected User Experience

1. Developer configures Accrete MCP server once in `.mcp.json`
2. During conversation, when discussing architecture/design, Claude automatically queries relevant decisions
3. Prior context appears naturally in Claude's responses—no user action required
4. Developer continues working without interruption

## User Impact

### Target Users

- **Primary**: Claude Code users doing AI-assisted development
- **Secondary**: Team leads maintaining decision registries

### Experience Changes

- **Before**: Run `accrete inject`, copy to CLAUDE.md, hope Claude reads it
- **After**: Prior decisions surface automatically when relevant to conversation
- **Transition**: Existing CLI users add MCP config, immediate benefit

### Migration Path

For existing users:

1. Add MCP server configuration to `.mcp.json`
2. Restart Claude Code to load server
3. Continue using CLI for `accrete add`, `accrete index rebuild` as needed

## Success Metrics

| Metric | Current | Target | Timeline |
|--------|---------|--------|----------|
| Manual inject commands per session | ~5 | 0 | Immediate |
| Time to context (decision lookup) | 30-60s | <3s | Immediate |
| User configuration steps | 5+ | 2 | Q1 2026 |

### Leading Indicators

- MCP server adoption rate vs CLI-only usage
- Reduction in manual `inject` command usage
- User feedback on "Claude knew about our decisions"

### Lagging Indicators

- Consistency of architectural decisions in AI-assisted code
- Reduction in "we already decided this" conversations
- Team knowledge transfer effectiveness

## Alternatives Considered

### Alternative 1: CLI-First with Manual Injection

Keep CLI as primary interface, improve `accrete inject` to be faster.

- **Pros**:
  - Simpler architecture (no MCP server)
  - Works with any AI assistant
  - User controls when context is injected
- **Cons**:
  - Requires user to anticipate context needs
  - Interrupts development flow
  - Pull model doesn't match AI conversation dynamics
- **Why rejected**: User research showed context is needed mid-conversation when developers can't anticipate it

### Alternative 2: VS Code Extension

Build dedicated VS Code extension for context injection.

- **Pros**:
  - Deep IDE integration
  - Visual decision browser
  - Works without Claude Code
- **Cons**:
  - Separate codebase to maintain
  - IDE-specific (not portable)
  - Duplicates MCP capabilities
- **Why rejected**: MCP provides the integration layer without IDE lock-in

## Related Decisions

- [ADR-006](../adr/ADR-006-mcp-sdk-with-stdio-transport-for-claude-code-integration.md) - Technical implementation of MCP SDK
- [ADR-007](../adr/ADR-007-singleton-pattern-for-long-running-mcp-services.md) - Performance optimization for long sessions
- [ADR-008](../adr/ADR-008-mcp-auto-discovery-via-instructions-field.md) - Auto-discovery enabling seamless UX

---

## Validation Checklist

Before submitting this PDR, verify:

- [x] Title is concise and descriptive
- [x] Product context explains user needs clearly
- [x] User impact section is complete
- [x] Success metrics are measurable and time-bound
- [x] At least 2 alternatives were considered
- [x] Related decisions are linked (if applicable)
- [x] YAML frontmatter is complete
- [x] Status is set correctly (proposed/accepted)
