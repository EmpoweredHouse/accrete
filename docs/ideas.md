# Decision Pipeline Improvements

Ideas for improving Accrete's decision detection, creation, and lifecycle management. Informed by analysis of [gsd-build/get-shit-done](https://github.com/gsd-build/get-shit-done) and real-world usage patterns.

---

## Background: GSD Analysis

**Get Shit Done (GSD)** is a context-engineering workflow system for Claude Code with 24+ skills, subagent orchestration, and file-based state management. Key patterns relevant to Accrete:

| Pattern | GSD Implementation | Accrete Application |
|---------|-------------------|-------------------|
| Structured decision capture | discuss-phase surfaces "gray areas" with targeted questions | `/accrete:enrich` skill for post-creation enrichment |
| Pre-execution validation | plan-checker verifies before execution | `accrete_check_decision` tool for duplicate detection |
| Goal-backward verification | verifier checks actual artifacts, not task completion | `/accrete:review` skill auditing decision completeness |
| Thin commands + detailed workflows | Commands are stubs referencing workflow files | Skills delegate to MCP tools for actual operations |
| File-based state evolution | PROJECT.md decisions table evolves after each phase | Decision records evolve through lifecycle states |

### GSD vs Accrete

| Aspect | GSD | Accrete |
|--------|-----|---------|
| Core focus | Context engineering for reliable AI code generation | Decision record management for AI-assisted development |
| Decision model | Informal (Markdown tables in PROJECT.md) | Formal (ADR/PDR/SDR with graph database + embeddings) |
| Skills | 24+ `/gsd:` slash commands | 3 `/accrete:` slash commands (currently) |
| State management | File-based (STATE.md, ROADMAP.md) | Graph database (Kuzu) + `.decisions/` files |
| Philosophy | "Claude writes all code, GSD makes it reliable" | "Provide decision context to AI assistants" |

The systems are complementary -- GSD could use Accrete as its decision storage backend, while Accrete can learn from GSD's workflow orchestration patterns.

---

## The Core Gap: Detection-to-Documentation Pipeline

### Current Flow

When Claude detects a decision in conversation (via MCP instructions), it calls `accrete_create_decision` which accepts:

```typescript
// src/services/mcp/tools/create.ts:30-48
{
  type: 'adr' | 'pdr' | 'sdr',
  title: string,
  context?: string,          // <-- single flat string
  status?: 'proposed' | 'accepted'
}
```

The `context` field is a single unstructured string. The resulting file has placeholder content in every section:

- `## Decision` -> `[State the decision]`
- `## Consequences` -> `[Describe the consequences]`
- `## Alternatives Considered` -> empty scaffolding
- `## Related Decisions` -> template links only
- YAML `authors` -> `"Author Name"` placeholder
- YAML `tags` -> `tag1`, `tag2` placeholders

### What Gets Lost

The conversation that triggered detection typically contains:
- The actual decision statement (commitment language)
- Alternatives that were discussed and rejected
- Trade-off reasoning and constraints
- Who participated in the discussion
- Related prior decisions that were referenced

None of this structured information reaches the decision file because the API accepts only a flat string.

### The Disconnect

Meanwhile, `/accrete:decide` (the skill) has a thorough 8-step dialog that captures all of this -- but it's never invoked by the detection pipeline. Detection calls the MCP tool directly, bypassing the skill entirely.

---

## Theme A: Rich Decision Creation Pipeline

**Goal**: Make proactive detection produce complete records, not skeletons.

### A1. Expand `accrete_create_decision` Input Schema

**File**: `src/services/mcp/tools/create.ts` (lines 30-48)

Add optional structured fields to the Zod schema:

```typescript
// New fields (all optional for backward compatibility)
decision: z.string().optional()
  .describe('The actual decision statement and key details'),
consequences_positive: z.array(z.string()).optional()
  .describe('Positive consequences of this decision'),
consequences_negative: z.array(z.string()).optional()
  .describe('Negative consequences or trade-offs'),
alternatives: z.array(z.object({
  name: z.string(),
  description: z.string().optional(),
  pros: z.array(z.string()).optional(),
  cons: z.array(z.string()).optional(),
  rejection_reason: z.string().optional(),
})).optional()
  .describe('Alternatives considered and why they were rejected'),
tags: z.array(z.string()).optional()
  .describe('Tags for categorization'),
related_decisions: z.array(z.string()).optional()
  .describe('IDs of related decisions (e.g., ADR-001)'),
supersedes: z.string().optional()
  .describe('ID of decision this supersedes'),
```

Old callers passing `{ type, title, context }` continue to work unchanged.

### A2. Rewrite Content Generation

**File**: `src/services/mcp/tools/create.ts` (lines 67-100)

The `generateDecisionContent` function currently only replaces frontmatter placeholders and optionally inserts a context blockquote. Expand it to populate all template sections from structured input:

- `## Context` from `input.context`
- `## Decision` from `input.decision`
- `## Consequences` subsections from `consequences_positive`/`consequences_negative`
- `## Alternatives Considered` from `input.alternatives` array (name, pros/cons, rejection reason)
- `## Related Decisions` from `input.related_decisions`

When a field is absent, keep the template placeholder text.

### A3. Enhance Frontmatter Generation

**File**: `src/services/template.ts` (lines 176-210)

Add `supersedes` and `superseded_by` to `FrontmatterOptions`. Pass `tags` and `supersedes` from the create tool input through to frontmatter generation.

---

## Theme B: Pre-Creation Checks + Decision Updates

**Goal**: Prevent duplicates and enable post-creation lifecycle management.

### B1. New `accrete_check_decision` MCP Tool

**New file**: `src/services/mcp/tools/check.ts`

Before creating a decision, Claude should check for duplicates and related records.

**Input**: `{ title: string, type?: string, context?: string }`

**Output**: `{ similar_decisions: [{id, title, status, score, type}], recommendation }` where recommendation is one of:
- `"create_new"` -- no close matches found
- `"review_existing"` -- similar decision exists (score > 0.6), Claude should read it first
- `"likely_duplicate"` -- very similar decision exists (score > 0.85)

**Implementation**: Use existing `SearchService.searchWithRelationships()` (same as `accrete_query`) with title+context as the query string, threshold 0.5.

**Pattern**: Follow `src/services/mcp/tools/query.ts` registration pattern (same service initialization, cleanup, error handling).

### B2. New `accrete_update_decision` MCP Tool

**New file**: `src/services/mcp/tools/update.ts`

Currently there is no way to update a decision via MCP after creation. This blocks:
- Status transitions (proposed -> accepted -> deprecated -> superseded)
- Adding tags after the fact
- Linking related decisions discovered later
- Appending content to sections

**Input**:
```typescript
{
  decisionId: string,           // e.g. "ADR-005"
  status?: 'proposed' | 'accepted' | 'deprecated' | 'superseded',
  superseded_by?: string,       // e.g. "ADR-008"
  add_tags?: string[],
  remove_tags?: string[],
  add_related?: string[],       // decision IDs to add to Related Decisions section
  append_content?: {
    section: string,            // e.g. "Context", "Consequences"
    content: string
  }
}
```

**Implementation**: Glob `.decisions/{type}/` for file matching the ID pattern, parse YAML frontmatter, apply updates, write back. The `.decisions/` file is the source of truth; the Kuzu graph rebuilds from it.

### B3. Register New Tools

**Files**:
- `src/services/mcp/mcp-server.ts` -- import and register `createCheckTool`, `createUpdateTool`
- `src/services/mcp/tools/index.ts` -- add re-exports

---

## Theme C: New Skills

**Goal**: Bridge the gap between fast MCP detection and thorough documentation.

### C1. `/accrete:enrich` Skill

**New file**: `templates/claude-commands/accrete/enrich.md`

Inspired by GSD's discuss-phase (structured questioning to surface "gray areas"):

1. **Load target**: Accept decision ID, or list proposed decisions if none given
2. **Analyze completeness**: Check each section for placeholder content vs. real content
3. **Report**: Show user which sections are filled, which are skeletons
4. **Dialog**: Conduct focused questioning per section (Context, Alternatives, Consequences)
5. **Update**: Use `accrete_update_decision` or full file rewrite
6. **Promote**: Offer status change from proposed to accepted

This completes the pipeline: detect -> create skeleton -> enrich when time allows.

### C2. `/accrete:review` Skill

**New file**: `templates/claude-commands/accrete/review.md`

Inspired by GSD's goal-backward verification:

1. **Load all decisions** via `accrete_list_decisions`
2. **Identify issues**:
   - Skeleton records (2+ sections with placeholder content)
   - Stale proposed (status "proposed" for >30 days)
   - Orphan decisions (no relationships to any other decision)
   - Potential conflicts (multiple accepted decisions in same domain)
3. **Present grouped report** by severity
4. **Offer actions**: enrich, accept, deprecate, link

### C3. Register Skills

**File**: `src/services/template.ts` (line 53-57)

Add `'enrich.md'` and `'review.md'` to the `CLAUDE_SKILLS` array so `accrete init` installs them to `.claude/commands/accrete/`.

---

## Theme D: Improved MCP Instructions

**Goal**: Better detection quality and richer context passing.

### D1. Pre-Creation Check Flow

**File**: `src/services/mcp/mcp-server.ts` (lines 79-128)

Replace "If user confirms, use accrete_create_decision" with:

```
Before creating a new decision:
1. Call accrete_check_decision with proposed title and type
2. If "likely_duplicate": tell user about existing decision, offer to update
3. If "review_existing": read similar decisions, ask if related/supersedes/distinct
4. If "create_new": proceed with accrete_create_decision

When creating, include ALL available context from the conversation:
- decision: the actual decision statement
- alternatives: what was considered and rejected
- consequences_positive/negative: expected outcomes
- tags: relevant categorization
- related_decisions: IDs found via check
```

### D2. Detection Confidence Filtering

Add to the MCP instructions:

```
Before interrupting, silently assess:
1. Is this a REAL decision (commitment language) or just exploration?
2. Can you classify the TYPE with high confidence?
3. Is the decision SIGNIFICANT enough to document?
Only interrupt if all three are true.
```

This reduces false positive interruptions from casual phrases like "let's go with blue."

### D3. Post-Creation Enrichment Prompt

Add guidance to remind users about enrichment:

```
After creating a decision via accrete_create_decision:
Note that the user can run /accrete:enrich <ID> later to fill in
missing sections like alternatives, consequences, and related decisions.
```

---

## Theme E: Search Skill Fix

**File**: `templates/claude-commands/accrete/search.md`

### E1. Use MCP Instead of CLI

Currently `/accrete:search` runs `accrete search "<query>" --limit 5 --verbose` via Bash. This:
- Requires the CLI binary to be in PATH
- Spawns a new process (slower)
- Bypasses graph relationship enrichment available via MCP

Change to use `accrete_query` MCP tool directly, with CLI fallback if MCP server is not running.

---

## Implementation Dependency Graph

```
Theme A (Rich Create) -----> no dependencies
Theme E (Search Fix)  -----> no dependencies

Theme B (Check + Update) --> depends on Theme A (structured content model)
Theme D (Instructions)  ---> depends on Theme B (references new tools)
Theme C (New Skills)    ---> depends on Theme B (uses update tool)
```

Themes A and E can be developed in parallel. Theme B follows A. Themes C and D follow B.

---

## File Impact Summary

| File | Themes | Changes |
|------|--------|---------|
| `src/services/mcp/tools/create.ts` | A | Expand schema, rewrite content generation |
| `src/services/template.ts` | A, C | Frontmatter enhancements, register new skills |
| `src/services/mcp/tools/check.ts` | B | **NEW** - duplicate/relationship check tool |
| `src/services/mcp/tools/update.ts` | B | **NEW** - decision update tool |
| `src/services/mcp/tools/index.ts` | B | Add re-exports for new tools |
| `src/services/mcp/mcp-server.ts` | B, D | Register tools, update instructions |
| `templates/claude-commands/accrete/enrich.md` | C | **NEW** - enrichment skill |
| `templates/claude-commands/accrete/review.md` | C | **NEW** - review skill |
| `templates/claude-commands/accrete/search.md` | E | Fix to use MCP tool |
