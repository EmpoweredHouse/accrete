<!--
================================================================================
SYNC IMPACT REPORT
================================================================================
Version change: 1.0.0 → 1.1.0 (MINOR - added mission statement and Open Source principle)

Modified principles: None

Added sections:
  - Mission Statement (project context)
  - Principle VI: Open Source First

Removed sections: None

Templates requiring updates:
  - .specify/templates/plan-template.md: ✅ Compatible (no changes needed)
  - .specify/templates/spec-template.md: ✅ Compatible (no changes needed)
  - .specify/templates/tasks-template.md: ✅ Compatible (no changes needed)

Follow-up TODOs: None
================================================================================
-->

# Accrete Constitution

## Mission

**Accrete** is an open source toolkit for compound knowledge in software development.

We believe that project knowledge—decisions, context, rationale—should compound over time rather
than decay. Each documented decision makes the next decision easier. The repository itself becomes
the memory, version-controlled, portable, and permanent.

This constitution establishes the non-negotiable principles that govern all contributions to and
uses of Accrete.

## Core Principles

### I. Repository-Native

All project knowledge MUST reside within the git repository. No external wikis, databases, or
third-party services for storing decisions, context, or documentation.

**Non-Negotiables**:
- Decision records stored in `.decisions/` directory structure
- Configuration stored in `.accrete/` directory
- All knowledge version-controlled alongside code
- Repository MUST be fully functional after `git clone` without external dependencies

**Rationale**: Portability, forkability, and permanence. Knowledge that lives outside the
repository gets lost, becomes stale, or becomes inaccessible. The repository is the single
source of truth.

### II. AI-First Design

All structures, formats, and conventions MUST be optimized for machine parsing while remaining
human-readable.

**Non-Negotiables**:
- Decision records use consistent, parseable Markdown structure
- Metadata in YAML frontmatter for programmatic access
- File naming conventions enable automated discovery (e.g., `NNN-slug.md`)
- Context injection points clearly defined and discoverable

**Rationale**: AI assistants are first-class consumers of project knowledge. Ambiguous or
inconsistent structures force re-explanation every session, defeating compound knowledge benefits.

### III. Decision Record Discipline

Every significant decision MUST be captured in a typed decision record with full context,
alternatives considered, and explicit lifecycle status.

**Non-Negotiables**:
- Three decision types: Strategy (SDR), Product (PDR), Architecture (ADR)
- Required fields: status, date, context, decision, consequences, alternatives
- Lifecycle states: Proposed → Accepted → Deprecated → Superseded
- Superseding decisions MUST reference and link to superseded records

**Rationale**: Decisions without recorded context get reversed. Alternatives not documented get
re-debated. The cost of recording is paid once; the cost of not recording is paid repeatedly.

### IV. Spec-First Development

Implementation MUST NOT begin until specification is complete and approved. Design artifacts
drive code, not the reverse.

**Non-Negotiables**:
- Feature specification (`spec.md`) required before implementation plan
- Implementation plan (`plan.md`) required before task breakdown
- Task list (`tasks.md`) required before coding begins
- Changes to scope require spec amendment, not ad-hoc implementation

**Rationale**: Code written without specification tends toward scope creep, inconsistency, and
rework. Specification forces clarity of thought before commitment of effort.

### V. Compound Knowledge

Each documented decision MUST make subsequent decisions easier by providing referenceable
context, precedent, and rationale.

**Non-Negotiables**:
- New decisions MUST reference related existing decisions where applicable
- Decision records MUST include enough context for future readers without original participants
- Context injection MUST automatically surface relevant decisions based on current work
- Knowledge graph connections maintained through explicit linking

**Rationale**: This is the core value proposition of Accrete. Isolated decisions provide linear
value; connected decisions provide exponential value through compound effects.

### VI. Open Source First

Accrete is built in the open, for the community. All development decisions prioritize the
broader ecosystem over proprietary advantage.

**Non-Negotiables**:
- All source code licensed under MIT
- No features gated behind proprietary extensions
- Public roadmap and transparent decision-making
- Community contributions reviewed and merged on merit
- Breaking changes communicated with migration paths and reasonable deprecation windows

**Rationale**: Compound knowledge benefits from network effects. The more teams that adopt
consistent patterns, the more valuable the shared tooling becomes. Open source maximizes this
compounding.

## Quality Standards

**Code Quality**:
- All code MUST pass linting and formatting checks before commit
- TypeScript strict mode enabled for all TypeScript projects
- Test coverage targets: 80% for core logic, 60% overall minimum

**Documentation Quality**:
- Every public API MUST have documented usage examples
- Decision records MUST be comprehensible without verbal explanation
- README MUST enable new contributors to run the project within 5 minutes

**Review Standards**:
- All PRs require at least one approval before merge
- Constitution compliance verified in every PR review
- Breaking changes require explicit decision record

## Development Workflow

**Branch Strategy**:
- `main` branch is always deployable
- Feature branches follow `NNN-feature-name` pattern matching spec numbers
- No direct commits to `main`

**Commit Standards**:
- Conventional commits format: `type(scope): description`
- Types: feat, fix, docs, refactor, test, chore
- Reference spec/task IDs in commit body where applicable

**Release Process**:
- Semantic versioning for all releases
- CHANGELOG.md updated with every release
- Decision records reviewed for relevance at each major version

## Governance

**Constitution Authority**:
This constitution supersedes all other practices, conventions, and guidelines. When conflicts
arise between this document and other guidance, this document prevails.

**Amendment Process**:
1. Propose amendment via PR with rationale in description
2. Discussion period: minimum 48 hours for minor changes, 1 week for principle changes
3. Approval requires explicit sign-off from project maintainers
4. Amendment MUST include migration plan for existing artifacts if applicable

**Versioning Policy**:
- MAJOR: Principle removal, redefinition, or backward-incompatible governance change
- MINOR: New principle added, section materially expanded, new requirement added
- PATCH: Clarifications, typo fixes, non-semantic refinements

**Compliance Review**:
- Every PR review MUST verify constitution compliance
- Quarterly review of constitution relevance and completeness
- Violations require remediation before merge

**Version**: 1.1.0 | **Ratified**: 2025-12-26 | **Last Amended**: 2025-12-26
