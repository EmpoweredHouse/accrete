<p align="center">
  <h1 align="center">🪨 Accrete</h1>
  <p align="center">
    <strong>Compound knowledge for AI-native development</strong>
  </p>
  <p align="center">
    <em>Each decision makes the next decision easier.</em>
  </p>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> •
  <a href="#cli-commands">CLI Commands</a> •
  <a href="#how-it-works">How It Works</a> •
  <a href="#features">Features</a> •
  <a href="#roadmap">Roadmap</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License">
  <img src="https://img.shields.io/badge/status-alpha-orange.svg" alt="Status">
  <img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg" alt="PRs Welcome">
</p>

---

## The Problem

Your AI coding assistant is brilliant—but it forgets everything the moment the session ends.

Every morning, you start over:
- 🔄 Re-explain the architecture
- 🔄 Re-justify the decisions
- 🔄 Re-teach the patterns your team spent months discovering

Meanwhile, your hard-won knowledge lives scattered across:
- 💬 Slack threads no one can find
- 📝 Meeting notes no one reads
- 🧠 The head of that engineer who left six months ago
- 📄 README files outdated the day they were written

**The result?** Teams make the same mistakes repeatedly. AI assistants give confidently wrong advice. Architectural decisions get reversed because no one remembers why they were made.

---

## The Solution

**The repository itself becomes the memory.**

Not a separate wiki. Not an external database. The repository—version-controlled, portable, forkable, and permanent.

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│   📋 STRATEGY      →    📦 PRODUCT      →    🏗️ ARCHITECTURE │
│   Why we exist          What we build        How we build   │
│                                                             │
│   Vision                PRDs                 ADRs           │
│   Business Model        User Stories         Tech Decisions │
│   Market Context        Feature Specs        Patterns       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
                              ↓
                    🤖 AI Context Injection
                              ↓
                Every session starts informed
```

---

## Quick Start

### 🚀 Try It Out
Run instantly without installing:
```bash
npx accrete init        # Initialize in current directory
npx accrete status      # Check decision counts
```

### ⚡ Regular Use
Install globally for permanent access:
```bash
npm install -g accrete
accrete init
accrete status
```

Then in **Claude Code**, create decision records and inject context:

```
# Create decision records with LLM assistance
/accrete.decide --type adr "Use PostgreSQL for primary database"
/accrete.decide --type pdr "Mobile-first approach"
/accrete.decide --type sdr "Open source strategy"

# Or let the LLM guide you to the right type
/accrete.decide

# Inject decisions into CLAUDE.md for AI context
/accrete.inject
```

---

## CLI Commands

### `accrete init`

Initialize Accrete in your repository:

```bash
accrete init                    # Initialize with default settings
accrete init --force            # Reinstall templates (preserves decisions)
accrete init --project-name foo # Set custom project name
```

Creates:
- `.decisions/adr/`, `.decisions/pdr/`, `.decisions/sdr/` directories
- `.accrete/config.yml` with project metadata
- `.accrete/templates/` with customizable decision templates

### `accrete status`

View repository status and decision counts:

```bash
accrete status
```

Output:
```
Accrete Status

Project: my-project
Initialized: 2025-01-15
Version: 1.0.0

Decision Records

  ADR:   3  Architecture Decision Record
  PDR:   2  Product Decision Record
  SDR:   1  Strategy Decision Record

Total: 6 decisions
```

### `/accrete.decide` (Claude Code Skill)

Create decision records with LLM assistance:

```
/accrete.decide --type adr "Use PostgreSQL"   # Specify type
/accrete.decide                                # Guided discovery
```

The skill:
- Checks repository initialization
- Guides you through gathering decision context
- Asks clarifying questions about alternatives and consequences
- Generates complete decision records with proper numbering

### `/accrete.inject` (Claude Code Skill)

Inject decision summaries into CLAUDE.md for AI context:

```
/accrete.inject                    # Inject all accepted decisions
/accrete.inject --status           # Check if context is current
/accrete.inject --type adr         # Inject only ADRs
/accrete.inject --include-proposed # Include proposed decisions
/accrete.inject --all              # Include all statuses
```

The skill:
- Reads decisions from `.decisions/` and extracts summaries
- Updates CLAUDE.md with a managed context section
- Tracks injection state for change detection
- Preserves existing CLAUDE.md content outside markers

---

## How It Works

### 📁 Structured Decision Records

Three layers of decisions, version-controlled alongside your code:

```
.decisions/
├── 📋 sdr/
│   ├── 001-vision-statement.md
│   ├── 002-competitive-positioning.md
│   └── 003-go-to-market-approach.md
├── 📦 pdr/
│   ├── 001-freemium-pricing-model.md
│   ├── 002-mobile-first-approach.md
│   └── 003-target-persona-definition.md
└── 🏗️ adr/
    ├── 001-use-postgresql-over-mongodb.md
    ├── 002-event-sourcing-for-audit-trail.md
    └── 003-monorepo-structure.md
```

### 🤖 AI Context Injection

Automatically load relevant decisions into every AI session:

```yaml
# .accrete/config.yml
context_injection:
  session_start:
    - decisions/strategy/001-vision-statement.md
    - decisions/architecture/active/*.md
    - decisions/product/current-sprint/*.md

  on_file_change:
    pattern: "src/api/**"
    inject: "decisions/architecture/*api*.md"
```

### 🔌 Claude Code Integration

**Available Now:**
```
/accrete.decide     →  Create decision record with LLM assistance
                       Supports --type adr|pdr|sdr or guided discovery

/accrete.inject     →  Inject decision summaries into CLAUDE.md
                       Supports --status, --type, --include-proposed, --all
```

**Available Now:**
```
/accrete.search     →  Semantic search for decisions with natural language
                       Uses local embeddings (Xenova/all-MiniLM-L6-v2)
```

**Coming Soon:**
```
/accrete.supersede  →  Update decision with new learning
```

### 📝 Decision Templates

Decision records are created via the `/accrete.decide` Claude Code skill, which uses LLM assistance to help you document decisions comprehensively:

```
# In Claude Code
/accrete.decide --type adr "Use PostgreSQL for primary database"
/accrete.decide --type pdr "Mobile-first approach"
/accrete.decide --type sdr "Open source strategy"
```

Each template includes:
- **YAML frontmatter** for AI parsing (type, status, date, authors, tags)
- **Guided sections** with prompts for context, decision, consequences
- **Validation checklist** to ensure completeness

Templates are bundled in [`templates/`](templates/) and copied to `.accrete/templates/` on init for customization.

---

## Architecture

Accrete follows a **local-first** philosophy. No cloud dependencies, no subscriptions—everything runs on your machine.

```
┌──────────────────────────────┐     ┌──────────────────────────┐
│     AI Coding Assistants     │     │   accrete-web (React)    │
│ (Claude Code, Cursor, etc.)  │     │   Decision Dashboard     │
└──────────────┬───────────────┘     └────────────┬─────────────┘
               │ MCP Protocol                     │ HTTP/WS
               └──────────────┬───────────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    accrete-server (FastAPI)                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │  Context    │  │   Search    │  │   Decision Lifecycle    │  │
│  │  Injection  │  │  (Hybrid)   │  │   Create/Supersede      │  │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘  │
└───────────────────────────┬─────────────────────────────────────┘
                            │
        ┌───────────────────┴───────────────────┐
        ▼                                       ▼
┌───────────────────┐               ┌───────────────────────────┐
│  ChromaDB (Local) │     sync      │   .decisions/ (Git)       │
│  Vector Index     │ ◄───────────► │   Source of Truth         │
│  .accrete/chroma/ │               │   sdr/ pdr/ adr/          │
└───────────────────┘               └───────────────────────────┘
```

### Why LanceDB?

| Requirement        | LanceDB                       | Cloud Alternatives            |
| ------------------ | ----------------------------- | ----------------------------- |
| 🔒 **Privacy**     | Data stored in `.accrete/lancedb/` | Requires data upload          |
| 💰 **Cost**        | Free (Open Source)            | Usage-based pricing           |
| 📡 **Offline**     | Full functionality            | Requires internet             |
| 🚀 **Setup**       | `npm install` (No Python/Docker)| API keys, accounts, config    |
| 🔄 **Portability** | Commit index to git (optional) | Separate sync/migration       |

---

## Features

| Feature                    | Description                                   |
| -------------------------- | --------------------------------------------- |
| 📝 **Decision Templates**   | ADRs, PDRs, SDRs with consistent structure    |
| 🧠 **Context Injection**    | Inject decision summaries into CLAUDE.md      |
| 🔍 **Hybrid Search**        | Semantic + keyword search with reranking      |
| 🔄 **Decision Lifecycle**   | Proposed → Accepted → Deprecated → Superseded |
| 🌳 **Repository-Native**    | No external services, everything in git       |
| 🤖 **AI-First**             | Structured for machines, readable for humans  |
| 🔌 **MCP Integration**      | Native Claude Code support via MCP protocol   |

---

## Design Philosophy

Learned from production AI knowledge systems:

| Principle | Implementation |
| --------- | -------------- |
| **Git = Source of Truth** | LanceDB is a cache that rebuilds from `.decisions/`. No sync issues, no migrations. |
| **Hybrid Search** | Combine semantic (meaning) + keyword (exact) + reranking for best results |
| **Layered Context** | Strategy → Product → Architecture hierarchy enables smart relevance |
| **Lazy Initialization** | Index builds on-demand, not at startup. Fast `git clone`, fast first run. |
| **Graceful Degradation** | Works without LanceDB (pattern matching), better with it (semantic search) |
| **Native Node.js** | No Python dependencies, pure JS/TS stack for easier installation. |

---

## The Compound Effect

| Session | Without Accrete                             | With Accrete                             |
| :-----: | ------------------------------------------- | ---------------------------------------- |
|  **1**  | Explain architecture from scratch           | AI reads ADRs, understands patterns      |
| **10**  | Still explaining basics                     | AI operates as informed team member      |
| **50**  | Knowledge scattered, inconsistent decisions | Compound knowledge, consistent evolution |
| **100** | New hire takes months to onboard            | Full context in first `git clone`        |

**The math:**
- Traditional: Each session costs ~same context-building effort
- Accrete: Each session benefits from all prior sessions

---

## Requirements

| Requirement  | Version                         | Purpose                        |
| ------------ | ------------------------------- | ------------------------------ |
| Node.js      | ≥18.0.0                         | CLI and tooling                |
| Python       | ≥3.9                            | ChromaDB vector database       |
| Git          | Any recent version              | Version control                |
| AI Assistant | Claude, GPT, Gemini, or any LLM | Context consumption            |

---

## Roadmap

### Phase 1: Foundation ✓
- [x] Decision record templates (ADR, PDR, SDR)
- [x] CLI for decision management (`accrete init`, `accrete status`)
- [x] Claude Code skill (`/accrete.decide`) with LLM-assisted decision creation
- [x] Basic context injection (`/accrete.inject`) into CLAUDE.md

### Phase 2: Intelligence (LanceDB) — In Progress
- [x] Local LanceDB integration (Node.js) for semantic indexing
- [x] Claude Code skill (`/accrete.search`) for semantic search with natural language
- [x] Local embeddings with Transformers.js (Xenova/all-MiniLM-L6-v2)
- [ ] Hybrid search (vector + keyword + reranking)
- [ ] Automatic relevance detection based on file context
- [ ] Decision conflict detection
- [ ] Deprecation suggestions based on age and references

### Phase 3: MCP Integration
- [ ] MCP server for Claude Code (`accrete-mcp`)
- [ ] Slash commands (`/accrete.context`, `/accrete.query`)
- [ ] Real-time context injection during sessions
- [ ] Decision creation from conversation context

### Phase 4: Web Interface
- [ ] React-based dashboard for decision browsing
- [ ] Decision timeline and relationship visualization
- [ ] Search interface with hybrid search results
- [ ] Decision lifecycle management (create, supersede, deprecate)
- [ ] Real-time sync with `.decisions/` directory and ChromaDB

### Phase 5: Ecosystem & Integrations
- [ ] **Spec-Kit Integration**: Seamless workflow with `/speckit.specify`, `/speckit.plan`, `/speckit.implement`
- [ ] **BMAD-Inspired Agents**: Standalone personas (`/accrete.architect`, `/accrete.pm`, `/accrete.dev`)
- [ ] GitHub Actions for decision validation
- [ ] IDE extensions (VS Code, JetBrains)
- [ ] Multi-model AI support
- [ ] Enterprise features (SSO, audit logs)
- [ ] **BMAD Bridge** (optional): Agent customization files for full BMAD installations
- [ ] **Party Mode**: Multi-agent collaboration for complex decisions

### Phase 6: Automatic Code Benchmark
- [ ] Automatic Code Benchmark using Accrete to measure the benefit
- [ ] Comparative analysis of AI performance with/without Accrete context
- [ ] Automated ROI and velocity reporting

---

## The Name

**Accrete** /əˈkriːt/ — *to grow or accumulate gradually*

In astronomy, accretion is how planets form: particles collect, gravity increases, more particles collect. Each addition makes the next more likely.

That's compound knowledge. Each decision documented makes the next decision easier. The knowledge doesn't just persist—it *accretes*.

---

## Contributing

We welcome contributions of all kinds:

1. 🍴 Fork the repository
2. 🌿 Create a feature branch (`git checkout -b feature/amazing`)
3. 💾 Commit your changes (`git commit -m 'Add amazing feature'`)
4. 📤 Push to the branch (`git push origin feature/amazing`)
5. 🔃 Open a Pull Request

### Areas We Need Help

- 📝 Decision templates for specific domains
- 📚 Documentation and examples
- 🐛 Bug reports and feature requests

---

## License

MIT © 2026

---

<p align="center">
  <em>"The best time to document a decision was when you made it.<br>The second best time is now."</em>
</p>
