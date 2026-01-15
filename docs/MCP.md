# Accrete MCP Server for Claude Code

Accrete provides a Model Context Protocol (MCP) server that integrates with Claude Code, enabling AI-assisted decision management directly in your coding sessions.

## Features

### Tools (Model-controlled)

| Tool | Description |
|------|-------------|
| `accrete_query` | Semantic search across all decisions |
| `accrete_list_decisions` | List decisions with filtering by type/status |
| `accrete_get_decision` | Retrieve full content of a specific decision |
| `accrete_context` | Get contextual summary of decisions for a topic |
| `accrete_create_decision` | Create new decision records |

### Resources (Context injection)

| Resource URI | Description |
|--------------|-------------|
| `accrete://decisions` | List of all decision records |
| `accrete://decisions/{type}` | Decisions filtered by type (adr, pdr, sdr) |
| `accrete://decisions/{type}/{number}` | Specific decision content |
| `accrete://decisions/tag/{tag}` | Decisions filtered by tag |
| `accrete://config` | Current MCP server configuration |

## Setup

### Prerequisites

1. Node.js 18+ installed
2. Claude Code CLI installed
3. Accrete installed in your project: `npm install accrete`

### Option 1: CLI Command (Recommended)

Run this command in your project directory:

```bash
claude mcp add -s project accrete npx accrete mcp start
```

### Option 2: Manual Configuration

1. Create `.mcp.json` in your project root:

```json
{
  "mcpServers": {
    "accrete": {
      "command": "npx",
      "args": ["accrete", "mcp", "start"]
    }
  }
}
```

2. Enable the server in `.claude/settings.local.json`:

```json
{
  "enabledMcpjsonServers": ["accrete"]
}
```

3. Restart Claude Code

### Verify Installation

```bash
claude mcp list
```

You should see:

```
accrete: npx accrete mcp start - ✓ Connected
```

## Configuration

Create `.accrete/mcp-config.yml` to customize behavior:

```yaml
mcp:
  # Logging level: debug, info, warn, error
  log_level: info

  # Maximum decisions to include in context
  max_decisions_in_context: 20

  # Only include decisions with these statuses
  include_statuses:
    - accepted

  # Exclude deprecated/superseded decisions
  exclude_deprecated: true

  # Enable file watching for real-time updates
  watch_enabled: true

  # Debounce time for file changes (ms)
  watch_debounce_ms: 500
```

### Environment Variables

| Variable | Description |
|----------|-------------|
| `ACCRETE_LOG_LEVEL` | Override log level (debug, info, warn, error) |
| `ACCRETE_MCP_CONFIG` | Path to custom config file |

## Usage Examples

### Semantic Search

Ask Claude: "What decisions do we have about authentication?"

Claude will use `accrete_query` to find relevant decisions.

### Get Context

Ask Claude: "Give me context on our database architecture decisions"

Claude will use `accrete_context` to summarize relevant ADRs.

### Create Decision

Ask Claude: "Create an ADR for using PostgreSQL as our primary database"

Claude will use `accrete_create_decision` to generate a new decision record.

### List Decisions

Ask Claude: "List all accepted architecture decisions"

Claude will use `accrete_list_decisions` with type and status filters.

## CLI Commands

```bash
# Start MCP server (stdio transport)
accrete mcp start

# Check server status and configuration
accrete mcp status

# Initialize default config file
accrete mcp config --init

# Show current configuration
accrete mcp config --show
```

## Troubleshooting

### Server not showing in `claude mcp list`

1. Ensure `.mcp.json` exists in project root
2. Add `"enabledMcpjsonServers": ["accrete"]` to settings
3. Restart Claude Code

### Connection errors

1. Check that `npx accrete mcp start` works standalone
2. Verify Node.js 18+ is installed
3. Run `accrete mcp status` for diagnostics

### No decisions found

1. Initialize the index: `accrete index init`
2. Ensure decisions exist in `.decisions/` directory
3. Check config filters aren't excluding all decisions

## Architecture

```
Claude Code <--stdio--> Accrete MCP Server <--> Kuzu Graph DB
                              |
                              +--> File Watcher (real-time updates)
                              +--> Decision Resources
                              +--> MCP Tools
```

The MCP server uses stdio transport for communication with Claude Code. Decision records are indexed in a Kuzu graph database for semantic search capabilities.

## Auto-Discovery

Accrete uses the MCP `instructions` field to tell Claude when to automatically use its tools. This is the same mechanism that Context7 uses for documentation lookups.

### When Claude Will Auto-Use Accrete

Claude is instructed to check decision records when:

- **Making architectural or technology decisions** - Before recommending patterns, libraries, or approaches
- **Before implementing significant features** - To understand prior decisions that may affect implementation
- **Discussing system design** - When trade-offs or design rationale is relevant
- **Investigating historical context** - When past decisions would inform current work

### How It Works

The MCP server provides instructions via `ServerOptions.instructions`:

```typescript
new McpServer(
  { name: 'accrete', version: '1.0.0' },
  {
    instructions: `Use this server to access project decision records...`
  }
);
```

Claude Code injects these instructions into the system prompt, creating automatic awareness similar to how Context7 enables automatic documentation lookups.

### Example Interaction

**You**: "I need to implement user authentication"

**Claude** (automatically): *Uses `accrete_context` to check for authentication-related decisions*

> "I found ADR-003 which documents the decision to use OAuth2 with JWT tokens. Based on this decision, here's how to implement authentication..."
