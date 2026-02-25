# Accrete Development Guidelines

## What We're Building

**Accrete is an AI Library** - a decision record management system designed for AI-assisted development workflows. It provides:

- **Decision Records**: ADRs (Architecture), PDRs (Product), SDRs (Strategy)
- **MCP Server**: Exposes decisions to AI assistants via Model Context Protocol
- **Graph Database**: Kuzu for relationships and semantic search (with local embeddings)
- **Claude Code Skills**: `/accrete:decide`, `/accrete:inject`, `/accrete:search`

Keep this context in mind when editing files - we're building tooling for AI assistants, not a traditional web app.

## Tech Stack

- **Runtime**: Node.js 18+ (LTS), TypeScript 5.3+
- **CLI**: Commander.js, chalk, inquirer
- **Database**: Kuzu (graph + vector search)
- **Embeddings**: @huggingface/transformers (local, no API calls)
- **MCP**: @modelcontextprotocol/sdk with stdio transport

## Project Structure

```
src/
  commands/       # CLI commands (init, decide, status, mcp)
  services/
    mcp/          # MCP server implementation
    graph/        # Kuzu graph database (includes vector search)
  models/         # TypeScript types and schemas
  utils/          # Shared utilities
templates/
  claude-commands/  # Source of truth for Claude Code skills
  decision-templates/  # ADR/PDR/SDR templates
.decisions/       # Project's own decision records
.claude/commands/ # Installed Claude Code skills (copied from templates)
```

## Claude Commands Workflow

**IMPORTANT**: When updating Claude Code skills:

1. **Edit templates first**: `templates/claude-commands/accrete/*.md`
2. **Install from templates**: Copy to `.claude/commands/accrete/`
3. **Never edit `.claude/commands/accrete/` directly** - changes will be lost

This ensures templates stay in sync and new projects get the latest skills.

## Code Style

- TypeScript strict mode
- ESM modules (`.js` extensions in imports)
- Zod for runtime validation
- Prefer composition over inheritance

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->

<!-- ACCRETE CONTEXT START -->
## Decision Records (via Accrete MCP)

This project uses Accrete for decision record management.

**Available via MCP tools:**
- `accrete_query` - Semantic search across decisions
- `accrete_list_decisions` - Browse all decisions with filtering
- `accrete_get_decision` - Retrieve specific decision by ID (e.g., ADR-001)
- `accrete_context` - Get contextual summary for a topic
- `accrete_create_decision` - Record new decisions

**Decision counts:** 8 ADRs, 5 PDRs, 2 SDRs

Query decisions when making architectural, product, or strategic choices.
<!-- ACCRETE CONTEXT END -->

## Active Technologies
- TypeScript 5.3+ / Node.js 18+ (LTS) + ai (Vercel AI SDK), @ai-sdk/anthropic, @ai-sdk/openai, simple-git, fast-xml-parser, diff (009-auto-code-benchmark)
- JSONL files in `.benchmarks/` (committed to git), JSON task corpus files (009-auto-code-benchmark)

## Recent Changes
- 009-auto-code-benchmark: Added TypeScript 5.3+ / Node.js 18+ (LTS) + ai (Vercel AI SDK), @ai-sdk/anthropic, @ai-sdk/openai, simple-git, fast-xml-parser, diff
