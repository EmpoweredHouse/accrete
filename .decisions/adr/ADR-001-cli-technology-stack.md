---
type: adr
number: 1
title: "CLI Technology Stack"
status: accepted
date: 2025-12-27
authors:
  - "Accrete Team"
supersedes:
superseded_by:
tags:
  - cli
  - typescript
  - tooling
---

# ADR-001: CLI Technology Stack

## Context

Accrete requires a command-line interface (CLI) that enables developers to:

- Initialize decision record infrastructure in repositories
- Query and manage decision records
- Integrate with AI coding assistants (Claude Code, Cursor, etc.)

Key constraints and requirements:

- **Cross-platform**: Must work on macOS, Linux, and Windows
- **Developer Experience**: Fast startup time, intuitive commands, helpful error messages
- **AI-Native**: Support for Claude Code skills (`.claude/commands/`)
- **Maintainability**: Strong typing, testable code, modern tooling
- **Distribution**: Easy installation via npm (`npx accrete init`)
- **Bundle Size**: Minimal dependencies for fast installation

## Decision

**We will use TypeScript with Node.js 18+ as the CLI runtime, Commander.js for argument parsing, and tsup for bundling.**

The complete technology stack:

| Component | Choice | Purpose |
|-----------|--------|---------|
| Runtime | Node.js 18+ | Cross-platform JavaScript runtime with ESM support |
| Language | TypeScript 5.x | Type safety and modern JavaScript features |
| CLI Framework | Commander.js | Mature, lightweight argument parsing |
| Bundler | tsup | Fast ESM bundling with tree-shaking |
| Testing | Vitest | Fast, TypeScript-native test runner |
| Module System | ESM | Modern module system with native Node.js support |

Key implementation details:

- **ESM-first**: Using `"type": "module"` in package.json for native ESM
- **Single Bundle**: tsup bundles all code into a single `dist/index.js` for fast startup
- **Shebang**: `#!/usr/bin/env node` enables direct execution
- **Templates Bundled**: Decision templates included in npm package, copied on init

## Consequences

### Positive

- **Type Safety**: TypeScript catches errors at compile time, reducing runtime bugs
- **Fast Development**: Vitest provides sub-second test feedback
- **Small Bundle**: ~12KB bundled size enables fast `npx` execution
- **Modern Tooling**: ESM and TypeScript are industry standards with excellent IDE support
- **Cross-Platform**: Node.js handles platform differences automatically

### Negative

- **Node.js Dependency**: Users must have Node.js 18+ installed
- **Bundle Complexity**: tsup configuration required for proper ESM output
- **Path Resolution**: ESM requires explicit `.js` extensions in imports

### Neutral

- **Commander.js Trade-off**: Simple but less feature-rich than alternatives like oclif
- **Single Executable**: Not compiled to native binary (could use pkg/nexe if needed later)

## Alternatives Considered

### Alternative 1: Go with Cobra

Native compiled binary using Go's Cobra CLI framework.

- **Pros**:
  - Single binary distribution, no runtime dependency
  - Faster cold start time
  - Strong typing and excellent tooling
- **Cons**:
  - Team less familiar with Go
  - Harder to share code with potential web dashboard
  - Cross-compilation complexity for multiple platforms
- **Why rejected**: TypeScript knowledge transfer is higher priority, and npm distribution is simpler for the target developer audience

### Alternative 2: Python with Click

Python CLI using Click framework, bundled with PyInstaller.

- **Pros**:
  - Excellent for AI/ML integration (ChromaDB is Python-native)
  - Rich CLI framework with great documentation
  - Strong typing with mypy
- **Cons**:
  - Python environment management is complex (venv, conda, etc.)
  - Slower startup time than Node.js
  - Bundle size with PyInstaller is large (~50MB+)
- **Why rejected**: Node.js provides better developer experience for CLI distribution via npm, and Python can be used for the ChromaDB integration layer separately

### Alternative 3: Deno

Deno runtime with built-in TypeScript support.

- **Pros**:
  - Native TypeScript, no transpilation needed
  - Single executable compilation
  - Modern security model with permissions
- **Cons**:
  - Smaller ecosystem than Node.js
  - npm compatibility layer still maturing
  - Compile-to-binary feature is newer
- **Why rejected**: Node.js ecosystem maturity and npm distribution are critical for adoption; Deno could be reconsidered in the future

## Related Decisions

- [PDR-001](../pdr/PDR-001-decision-record-templates.md) - Templates this CLI manages

---

## Validation Checklist

- [x] Title is concise and descriptive
- [x] Context explains the "why" clearly
- [x] Decision is stated in active voice
- [x] At least 2 alternatives were considered
- [x] Consequences include both positive and negative
- [x] Related decisions are linked (if applicable)
- [x] YAML frontmatter is complete
- [x] Status is set correctly (proposed/accepted)
