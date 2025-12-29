---
name: accrete.search
description: Search decision records semantically using natural language
location: project
---

# /accrete.search - Semantic Decision Search

Search for related decision records (ADR, PDR, SDR) using natural language queries.

## Usage

```
/accrete.search <query>
```

## Arguments

- `<query>`: Natural language description of what you're looking for

## Examples

```
/accrete.search authentication approach
/accrete.search database selection
/accrete.search API versioning strategy
/accrete.search why we chose TypeScript
```

## Behavior

1. **Check Index Status**: Verify the semantic index is initialized
   - If not initialized, display message: "Semantic index not initialized. Run `accrete index init` first."

2. **Execute Search**: Run the semantic search with optimal settings
   ```bash
   accrete search "<query>" --limit 5 --verbose
   ```

3. **Format Results**: Present results in a clear, actionable format

## Output Format

### When Results Found

```markdown
## Related Decisions

Found {N} decisions related to your query:

1. **[{ID}: {Title}]({path})** ({score}% match)
   > {excerpt}

2. **[{ID}: {Title}]({path})** ({score}% match)
   > {excerpt}

...
```

### When No Results Found

```markdown
## Related Decisions

No decisions found matching your query "{query}".

**Suggestions:**
- Try broader or different keywords
- Check if the index is up to date with `accrete index status`
- Rebuild the index with `accrete index rebuild` if needed
```

### When Index Not Initialized

```markdown
## Semantic Index Not Ready

The semantic index has not been initialized yet.

**To set up semantic search:**
1. Run `accrete index init` to create the index
2. Wait for indexing to complete
3. Try your search again
```

## Implementation Notes

- Uses local embeddings by default (Xenova/all-MiniLM-L6-v2)
- Similarity threshold: 0.7 (70% minimum match)
- Returns up to 5 most relevant results
- Excerpts are limited to ~200 characters

## Related Commands

- `accrete index init` - Initialize the semantic index
- `accrete index status` - Check index status
- `accrete index sync` - Sync index with filesystem changes
- `accrete search` - Direct CLI search command
