---
type: pdr
number: 4
title: "Proactive Decision Detection in Conversations"
status: accepted
date: 2026-01-18
authors:
  - "Karol Wojtaszek"
supersedes:
superseded_by:
tags:
  - decision-capture
  - ux
  - automation
  - mcp
---

# PDR-004: Proactive Decision Detection in Conversations

## Product Context

Developers make decisions constantly during AI-assisted development:
- "Let's use PostgreSQL instead of MongoDB"
- "We should split this into a microservice"
- "The API will be REST, not GraphQL"

These moments pass, implementation continues, but the decision and its reasoning are never captured. Weeks later: "Why did we choose Postgres?" Nobody remembers.

PDR-003 established MCP as the primary interface. This decision defines how that interface should behave to capture decisions automatically.

**User need**: Capture decisions at the moment they're made, with minimal friction, without requiring users to remember to document.

## Decision

**We will have Claude proactively detect decision moments and offer to document them, with user confirmation before creating.**

### User Experience

1. User and Claude discuss options, trade-offs, reach a conclusion
2. Claude recognizes a decision was made
3. Claude interrupts: "📋 This looks like a [type] decision: **[summary]**. Would you like to document it?"
4. User confirms or declines
5. If confirmed, decision is created via `accrete_create_decision`

### Detection Triggers

- Commitment language: "we'll use", "let's go with", "decided on"
- Comparative resolution: "X over Y", "instead of", "rather than"
- Trade-off conclusion: after discussing pros/cons

### Type Inference

Claude suggests decision type based on context:
- **ADR**: technology, framework, database, API, architecture
- **PDR**: user, feature, priority, UX, interface
- **SDR**: market, compete, position, growth, business

### Escape Hatch

User can say "just exploring" or "don't document this" to disable detection temporarily.

## User Impact

### Target Users

- **Primary**: Developers using Claude Code for day-to-day work
- **Secondary**: Teams wanting to build institutional knowledge

### Experience Changes

- **Before**: Decisions happen, are forgotten, must be reconstructed later
- **After**: Claude prompts to capture decisions as they happen
- **Transition**: Automatic—works immediately after MCP server update

### Friction Points Addressed

| Before | After |
|--------|-------|
| Must remember to document | Prompted automatically |
| Must switch to CLI | Inline in conversation |
| Must recall context later | Captured in the moment |

## Success Metrics

| Metric | Current | Target | Timeline |
|--------|---------|--------|----------|
| Decisions documented per session | ~0 | 1-3 | Immediate |
| Context quality (reasoning captured) | Low | High | Immediate |
| User effort to document | Manual CLI | Single confirmation | Immediate |

### Leading Indicators

- Users confirm decision prompts (vs. declining)
- Reduction in "why did we decide X?" questions
- Decision records include rationale, not just conclusion

### Lagging Indicators

- Architectural consistency over time
- Faster onboarding for new team members
- Fewer repeated decision discussions

## Alternatives Considered

### Alternative 1: No Proactive Detection (CLI Only)

Keep current behavior—users must explicitly run commands to create decisions.

- **Pros**:
  - No interruptions during conversation
  - User has full control
  - Simpler implementation
- **Cons**:
  - Decisions forgotten in the moment
  - Context lost by time user remembers to document
  - Low adoption (friction too high)
- **Why rejected**: Defeats the purpose of seamless knowledge capture

### Alternative 2: Always Auto-Document (No Confirmation)

Automatically create decision records without asking.

- **Pros**:
  - Zero friction for user
  - Maximum capture rate
- **Cons**:
  - Many false positives (exploratory discussions captured)
  - User loses control
  - Registry polluted with non-decisions
- **Why rejected**: Quality over quantity; user must validate what's a real decision

### Alternative 3: Batch at Session End

Review conversation at end and suggest multiple decisions at once.

- **Pros**:
  - Non-intrusive during work
  - Single review moment
- **Cons**:
  - Context is stale
  - Harder to recall reasoning
  - May skip session-end review entirely
- **Why rejected**: Real-time capture preserves context quality

## Related Decisions

- [PDR-003](./PDR-003-mcp-integration-as-primary-ai-assistant-interface.md) - Establishes MCP as primary interface
- [ADR-008](../adr/ADR-008-mcp-auto-discovery-via-instructions-field.md) - Technical mechanism for behavior injection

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
