---
type: pdr
number: 2
title: "Accrete CLI for Decision Management"
status: accepted
date: 2025-12-27
authors:
  - "Accrete Team"
supersedes:
superseded_by:
tags:
  - cli
  - developer-experience
  - ai-native
---

# PDR-002: Accrete CLI for Decision Management

## Product Context

AI coding assistants (Claude Code, Cursor, GitHub Copilot) are transforming software development, but they suffer from a critical limitation: **session amnesia**. Every conversation starts from zero, forcing developers to repeatedly re-explain architecture, justify decisions, and re-teach patterns.

Key observations driving this decision:

- **Knowledge Fragmentation**: Decision context lives in Slack threads, meeting notes, outdated READMEs, and departing engineers' heads
- **AI Context Window Limits**: Even with large context windows, manually loading relevant decisions is tedious and error-prone
- **Version Control Gap**: Architecture decisions are rarely version-controlled alongside the code they describe
- **Onboarding Friction**: New team members take months to understand "why" decisions were made

Market opportunity:

- Developers are adopting AI assistants at unprecedented rates
- No existing tool bridges the gap between decision documentation and AI context injection
- ADR (Architecture Decision Record) adoption is growing but lacks AI-native tooling

## Decision

**We will build a CLI tool that initializes and manages structured decision records in repositories, with native integration for AI coding assistants.**

Key product direction:

- **Repository-Native**: All decisions stored in `.decisions/` directory, version-controlled with code
- **Hybrid Architecture**: CLI for deterministic operations + Claude Code skill for LLM-assisted authoring
- **Three Decision Types**: ADR (architecture), PDR (product), SDR (strategy) covering full decision hierarchy
- **Zero Cloud Dependencies**: Local-first, no accounts, no subscriptions

Target user segment:

- Primary: Solo developers and small teams using AI coding assistants
- Secondary: Engineering teams wanting to improve decision documentation practices

Expected user experience:

1. Run `accrete init` to set up decision infrastructure
2. Use `/accrete.decide` in Claude Code to create decisions with LLM guidance
3. Run `accrete status` to view decision counts
4. AI assistants automatically have access to decisions for context

## User Impact

### Target Users

- Primary: Developers using Claude Code, Cursor, or similar AI assistants
- Secondary: Technical leads responsible for architecture documentation
- Tertiary: New team members onboarding to existing projects

### Experience Changes

- **Before**: Decisions scattered across tools, AI assistants lack context, same explanations repeated daily
- **After**: Decisions version-controlled with code, AI assistants can reference them, knowledge compounds over time
- **Transition**: Run `accrete init` once, start documenting decisions incrementally

### Migration Path

For teams with existing documentation:

1. Initialize Accrete with `accrete init`
2. Gradually migrate existing ADRs to `.decisions/adr/` format
3. Create new decisions using `/accrete.decide` skill
4. Archive old documentation locations

## Success Metrics

| Metric | Current | Target | Timeline |
|--------|---------|--------|----------|
| npm weekly downloads | 0 | 500 | Q1 2025 |
| GitHub stars | 0 | 100 | Q1 2025 |
| Active repositories | 0 | 50 | Q2 2025 |

### Leading Indicators

- CLI download growth rate week-over-week
- GitHub issues and feature requests (engagement signal)
- `/accrete.decide` usage frequency (Claude Code skill adoption)

### Lagging Indicators

- Repository retention (still using after 30 days)
- Decision count per repository (adoption depth)
- Community contributions (PRs, template suggestions)

## Alternatives Considered

### Alternative 1: Web Application Only

Build a web-based decision management platform with API.

- **Pros**:
  - Richer UI for browsing and searching decisions
  - Easier collaboration features
  - Usage analytics built-in
- **Cons**:
  - Requires cloud infrastructure and hosting
  - Creates vendor lock-in
  - Decisions separate from code repository
  - Requires authentication and accounts
- **Why rejected**: Conflicts with local-first philosophy and developer preference for CLI tools that integrate with existing workflows

### Alternative 2: IDE Extension Only

Build VS Code/JetBrains extensions instead of CLI.

- **Pros**:
  - Rich IDE integration
  - Visual decision browsing
  - Inline decision creation
- **Cons**:
  - Must build and maintain multiple extensions
  - Excludes terminal-first developers
  - Harder to integrate with CI/CD pipelines
- **Why rejected**: CLI provides universal access; IDE extensions can be added later as enhancement

### Alternative 3: Git Hook Integration

Enforce decision documentation through git pre-commit hooks.

- **Pros**:
  - Automatic enforcement of documentation
  - Catches decisions at commit time
- **Cons**:
  - Friction in development workflow
  - Developers may resist mandatory documentation
  - Difficult to integrate with AI assistance
- **Why rejected**: Prefer opt-in approach that encourages documentation without blocking commits

## Related Decisions

- [PDR-001](./PDR-001-decision-record-templates.md) - Template design for decision records
- [ADR-001](../adr/ADR-001-cli-technology-stack.md) - Technology stack enabling this product

---

## Validation Checklist

- [x] Title is concise and descriptive
- [x] Product context explains user needs clearly
- [x] User impact section is complete
- [x] Success metrics are measurable and time-bound
- [x] At least 2 alternatives were considered
- [x] Related decisions are linked (if applicable)
- [x] YAML frontmatter is complete
- [x] Status is set correctly (proposed/accepted)
