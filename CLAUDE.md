# accrete Development Guidelines

Auto-generated from all feature plans. Last updated: 2025-12-26

## Active Technologies
- Markdown with YAML frontmatter + None (pure markdown templates) (001-decision-record-templates)
- Filesystem (`.decisions/` directory with type subdirectories) (001-decision-record-templates)
- TypeScript 5.x, Node.js 18+ (LTS) + Commander.js (CLI framework), js-yaml (YAML parsing), chalk (terminal styling), inquirer (interactive prompts) (002-cli-decision-management)
- Filesystem - Markdown files with YAML frontmatter in `.decisions/` and `.accrete/` directories (002-cli-decision-management)
- Markdown (Claude Code skill) + existing TypeScript services for reference + None - pure Claude Code skill using Read/Write/Glob tools (003-context-injection)
- Filesystem - reads `.decisions/**/*.md`, writes to `CLAUDE.md` and `.accrete/injection-state.yml` (003-context-injection)

- (001-decision-record-templates)

## Project Structure

```text
backend/
frontend/
tests/
```

## Commands

# Add commands for 

## Code Style

: Follow standard conventions

## Recent Changes
- 003-context-injection: Added Markdown (Claude Code skill) + existing TypeScript services for reference + None - pure Claude Code skill using Read/Write/Glob tools
- 002-cli-decision-management: Added TypeScript 5.x, Node.js 18+ (LTS) + Commander.js (CLI framework), js-yaml (YAML parsing), chalk (terminal styling), inquirer (interactive prompts)
- 001-decision-record-templates: Added Markdown with YAML frontmatter + None (pure markdown templates)


<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
