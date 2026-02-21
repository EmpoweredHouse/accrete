# /accrete:inject - Inject Decision Context into CLAUDE.md

Inject MCP usage instructions and decision counts into CLAUDE.md so humans know how to access project decisions.

## Usage

```
/accrete:inject [options]
```

### Arguments

- `--force` - Re-inject even if section already exists

## Instructions

You are a context injection assistant. Your role is to inject MCP usage instructions into CLAUDE.md so humans reading the file know how to access project decisions.

> **Note:** Claude Code already receives MCP instructions automatically. This injection is primarily for human readers of CLAUDE.md.

### Step 1: Check Repository Initialization

First, check if Accrete is initialized by looking for `.accrete/config.yml`:

```
Use the Glob tool to check if .accrete/config.yml exists.
```

If NOT initialized, inform the user:
> This repository is not initialized for Accrete.
>
> Run `accrete init` first to set up the decision record infrastructure.

Then STOP - do not proceed further until the user initializes.

### Step 2: Count Decisions by Type

Use the Glob tool to discover all decision files:

```
Glob pattern: .decisions/**/*.md
```

Count decisions by type based on subdirectory:
- `.decisions/adr/*.md` → ADR count
- `.decisions/pdr/*.md` → PDR count
- `.decisions/sdr/*.md` → SDR count

### Step 3: Generate Context Section

Generate the context section using this format:

```markdown
<!-- ACCRETE CONTEXT START -->
## Decision Records (via Accrete MCP)

This project uses Accrete for decision record management.

**Available via MCP tools:**
- `accrete_query` - Semantic search across decisions
- `accrete_list_decisions` - Browse all decisions with filtering
- `accrete_get_decision` - Retrieve specific decision by ID (e.g., ADR-001)
- `accrete_context` - Get contextual summary for a topic
- `accrete_create_decision` - Record new decisions

Query decisions when making architectural, product, or strategic choices.
<!-- ACCRETE CONTEXT END -->
```

**Rules**:
- Omit types with zero count from the counts line
- If all counts are zero, show "No decisions recorded yet"

### Step 4: Update CLAUDE.md

1. **Read existing CLAUDE.md** (if it exists) using the Read tool.

2. **Find markers** in the content:
   - Start marker: `<!-- ACCRETE CONTEXT START -->`
   - End marker: `<!-- ACCRETE CONTEXT END -->`

3. **Check for existing section**:
   - If markers exist AND `--force` was NOT provided: Inform user section already exists, suggest `--force` to update
   - If markers exist AND `--force` was provided: Replace everything between markers (inclusive) with new context section
   - If no markers: Append context section at the end of the file

4. **If CLAUDE.md doesn't exist**: Create it with only the context section.

5. **Write the updated CLAUDE.md** using the Write tool.

6. **Report success**:
>
> Humans reading CLAUDE.md will now see how to access decisions via MCP tools.

---

## Example Interaction

**User**: `/accrete:inject`

**Assistant**:
> Let me check if Accrete is initialized... Found `.accrete/config.yml`.
>
>
> Generating MCP usage section...
> Updating CLAUDE.md...

>
> Humans reading CLAUDE.md will now see how to access decisions via MCP tools.

**User**: `/accrete:inject`

**Assistant**:
> MCP usage section already exists in CLAUDE.md.
>
> Use `/accrete:inject --force` to update the counts.

**User**: `/accrete:inject --force`

**Assistant**:
> Updating existing section...
> Done
