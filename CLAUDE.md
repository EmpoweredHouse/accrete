# accrete Development Guidelines

Auto-generated from all feature plans. Last updated: 2025-12-26

## Active Technologies
- Markdown with YAML frontmatter + None (pure markdown templates) (001-decision-record-templates)
- Filesystem (`.decisions/` directory with type subdirectories) (001-decision-record-templates)
- TypeScript 5.x, Node.js 18+ (LTS) + Commander.js (CLI framework), js-yaml (YAML parsing), chalk (terminal styling), inquirer (interactive prompts) (002-cli-decision-management)
- Filesystem - Markdown files with YAML frontmatter in `.decisions/` and `.accrete/` directories (002-cli-decision-management)
- Markdown (Claude Code skill) + existing TypeScript services for reference + None - pure Claude Code skill using Read/Write/Glob tools (003-context-injection)
- Filesystem - reads `.decisions/**/*.md`, writes to `CLAUDE.md` and `.accrete/injection-state.yml` (003-context-injection)
- TypeScript 5.x, Node.js 18+ (LTS) + Kuzu (graph DB), Transformers.js (embeddings), Commander.js (CLI) (005-kuzu-graph-database)
- `.kuzu/` directory (embedded graph database, git-ignorable) (005-kuzu-graph-database)
- TypeScript 5.3+, Node.js 18+ (LTS) + Commander.js (CLI), Kuzu (graph DB), @huggingface/transformers (embeddings), chalk (terminal styling) (006-decision-conflict-detection)
- Kuzu graph database (`.kuzu/` directory), dismissed conflicts in `.accrete/conflicts.yml` (006-decision-conflict-detection)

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
- 006-decision-conflict-detection: Added TypeScript 5.3+, Node.js 18+ (LTS) + Commander.js (CLI), Kuzu (graph DB), @huggingface/transformers (embeddings), chalk (terminal styling)
- 005-kuzu-graph-database: Added TypeScript 5.x, Node.js 18+ (LTS) + Kuzu (graph DB), Transformers.js (embeddings), Commander.js (CLI)
- 003-context-injection: Added Markdown (Claude Code skill) + existing TypeScript services for reference + None - pure Claude Code skill using Read/Write/Glob tools


<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
