---
type: pdr
number: 001
title: "Implement Decision Record Templates (ADR, PDR, SDR)"
status: accepted
date: 2025-12-27
authors:
  - "Claude Code"
supersedes:
superseded_by:
tags:
  - templates
  - decision-records
  - foundation
  - phase-1
---

# PDR-001: Implement Decision Record Templates (ADR, PDR, SDR)

## Product Context

Accrete is a tool for compound knowledge in AI-native development. The core value proposition is that each decision documented makes the next decision easier, with AI assistants able to reference historical context.

**User Problem**: Development teams lack a structured way to document decisions that:
- AI assistants can parse and understand
- Remain discoverable months or years later
- Connect strategy, product, and architecture decisions
- Are version-controlled alongside code

**Market Opportunity**: The rise of AI coding assistants (Claude Code, Cursor, Windsurf) creates demand for machine-readable project context. Decision records are a proven practice (ADRs have been used since 2011) but lack AI-first tooling.

**Business Constraints**:
- Must be foundation for all future Accrete features
- Templates must work without CLI (manual workflow) initially
- Must be simple enough for immediate adoption

## Decision

**We will implement three decision record templates (ADR, PDR, SDR) bundled with the Accrete package.**

Key aspects:
- **Three-tier hierarchy**: Strategy (SDR) informs Product (PDR) informs Architecture (ADR)
- **YAML frontmatter**: Machine-parseable metadata for AI consumption
- **CLI integration**: Templates used by `accrete decide` command
- **Nygard format**: Industry-standard ADR structure as foundation
- **Guided sections**: Tips and examples to ensure quality decisions

## User Impact

### Target Users

- Primary: Development teams using AI coding assistants
- Secondary: Engineering managers documenting architectural decisions
- Secondary: Product managers documenting product strategy

### Experience Changes

- **Before**: Decisions scattered across Slack, meetings, heads; AI starts fresh each session
- **After**: Structured templates guide decision documentation; AI reads context from `.decisions/`
- **Transition**: Teams copy templates and start documenting new decisions immediately

### Migration Path

For teams adopting Accrete:

1. Run `npx accrete init` to create `.decisions/` directory structure
2. Start with critical decisions (architecture choices, product direction)
3. Gradually document existing tribal knowledge as SDRs/PDRs/ADRs

## Success Metrics

| Metric | Current | Target | Timeline |
|--------|---------|--------|----------|
| Template types available | 0 | 3 | Phase 1 (complete) |
| Required sections per template | N/A | 5-7 | Phase 1 (complete) |
| YAML frontmatter fields | N/A | 9 | Phase 1 (complete) |

### Leading Indicators

- Templates created and validated (DONE)
- Documentation complete with quickstart guide (DONE)
- README updated with usage instructions (DONE)

### Lagging Indicators

- User adoption of templates (post-launch)
- Decision record quality (section completion rate)
- AI assistant context injection success rate

## Alternatives Considered

### Alternative 1: Single Universal Template

Use one template for all decision types with optional sections.

- **Pros**:
  - Simpler to maintain
  - Lower learning curve
- **Cons**:
  - Strategy decisions need different context than architecture decisions
  - User impact irrelevant for technical ADRs
  - Success metrics differ by decision type
- **Why rejected**: Three specialized templates better guide users to capture type-appropriate context

### Alternative 2: Template-in-User-Project

Store templates in `.decisions/templates/` within user projects.

- **Pros**:
  - Visible to users
  - Customizable per project
- **Cons**:
  - Pollutes user's decision directory
  - Harder to update with new Accrete versions
  - Users shouldn't need to manage tool internals
- **Why rejected**: Templates are tool internals; CLI handles template usage. User project only contains their actual decisions.

## Related Decisions

- [SDR-001](../sdr/SDR-001-vision-statement.md) - Strategic vision driving this product direction
- Future: ADR for YAML frontmatter schema design
- Future: ADR for CLI architecture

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
