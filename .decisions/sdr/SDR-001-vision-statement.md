---
type: sdr
number: 1
title: "Accrete Vision Statement"
status: accepted
date: 2025-12-25
authors:
  - "Accrete Team"
tags:
  - vision
  - strategy
  - compound-knowledge
---

# Accrete: Compound Knowledge for AI-Native Development

> *"Each decision makes the next decision easier."*

---

## The Problem No One Talks About

Your AI coding assistant is brilliant. It can write entire features, debug complex systems, and refactor thousands of lines of code. But there's a dirty secret: **it forgets everything the moment the session ends.**

Every morning, you start over. You re-explain the architecture. You re-justify the decisions. You re-teach the patterns your team spent months discovering. Your AI assistant has the memory of a goldfish with a PhD.

Meanwhile, your team's hard-won knowledge lives scattered across:
- Slack threads no one can find
- Meeting notes no one reads
- The head of that engineer who left six months ago
- PRs with context buried in comments
- README files that were outdated the day they were written

**The result?** Teams make the same mistakes repeatedly. New contributors take months to become productive. AI assistants give confidently wrong advice because they lack context. Architectural decisions get reversed because no one remembers why they were made.

This isn't a tooling problem. It's a **knowledge compounding problem.**

---

## The Insight

The most productive AI-native teams have discovered something: **the repository itself can be the memory.**

Not a separate wiki. Not an external database. Not a third-party service that might disappear. The repository - version-controlled, portable, forkable, and permanent.

When you encode decisions, context, and learnings directly into your codebase:
- Every clone carries the full institutional knowledge
- Every fork inherits the decision history
- Every AI session starts with complete context
- Every contributor - human or AI - learns from accumulated wisdom

**This is compound knowledge.** Each documented decision makes future decisions faster, cheaper, and more accurate. The knowledge doesn't just persist - it *accumulates*.

---

## Introducing Accrete

**Accrete** is an open source framework for compound knowledge in software development. It provides structured repositories for the three layers of decisions that shape every project:

```
--------------------------------------------------------------
|                    STRATEGY LAYER                          |
|         Vision " Business Model " Market Context           |
|                     (Why we exist)                         |
--------------------------------------------------------------
|                    PRODUCT LAYER                           |
|           PRDs " User Stories " Feature Specs              |
|                    (What we build)                         |
--------------------------------------------------------------
|                  ARCHITECTURE LAYER                        |
|              ADRs " Technical Decisions " Patterns         |
|                    (How we build)                          |
--------------------------------------------------------------
```

Each layer feeds the next. Strategy informs product. Product informs architecture. And when the architecture reveals strategic constraints, the feedback flows upward.

---

## How It Works

### 1. Structured Decision Records

Accrete provides templates and tooling for three decision types:

**Architecture Decision Records (ADRs)**
```
.decisions/
  architecture/
    001-use-postgresql-over-mongodb.md
    002-event-sourcing-for-audit-trail.md
    003-monorepo-structure.md
```

Each ADR captures: context, decision, consequences, and status. When an AI assistant encounters a technical choice, it consults the ADR repository first.

**Product Decision Records (PDRs)**
```
.decisions/
  product/
    001-freemium-pricing-model.md
    002-mobile-first-approach.md
    003-target-persona-definition.md
```

PDRs document the *why* behind product choices. Why this feature over that one? Why this user segment? What hypotheses are we testing?

**Strategy Decision Records (SDRs)**
```
.decisions/
  strategy/
    001-vision-statement.md
    002-competitive-positioning.md
    003-go-to-market-approach.md
```

SDRs provide business context that shapes everything downstream. They answer: What are we trying to become? What constraints are we operating under?

### 2a. Spec-Kit Integration

Accrete integrates seamlessly with GitHub's spec-kit workflow:

```
/accrete.context    → Inject relevant decisions into current session
/accrete.decide     → Create new decision record with full context
/accrete.supersede  → Update decision with new learning
/accrete.query      → Search decision history with natural language
```

When you run `/speckit.specify`, Accrete automatically surfaces relevant prior decisions. When `/speckit.implement` encounters an architectural choice, it checks existing ADRs before proposing alternatives.

### 2b. BMAD-Inspired Agents

Accrete provides specialized AI personas inspired by the [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) framework. Unlike generic AI assistants, these agents bring domain expertise and decision-awareness to every interaction:

```
/accrete.architect  → Systems design with ADR awareness
/accrete.pm         → Product decisions with SDR/PDR context
/accrete.dev        → Implementation aligned with architecture
```

**How It Works:**

Each agent automatically loads relevant decision records before responding:
- **Architect** reads all ADRs before proposing patterns, ensuring consistency
- **PM** reads the vision statement and PDRs before product decisions
- **DEV** consults ADRs when encountering implementation choices

**Agent-Decision Flow:**
```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   /accrete  │     │   /accrete  │     │   /accrete  │
│  .architect │     │     .pm     │     │    .dev     │
└──────┬──────┘     └──────┬──────┘     └──────┬──────┘
       │                   │                   │
       ▼                   ▼                   ▼
   Reads ADRs         Reads SDRs          Reads ADRs
   + PDRs             + PDRs              + specs
       │                   │                   │
       ▼                   ▼                   ▼
   Creates new        Creates new         Follows
   ADRs when          PDRs when           established
   needed             needed              patterns
```

This creates **compound intelligence**: each agent inherits the accumulated wisdom of every documented decision.

### 3. AI Context Injection

Every AI session begins with relevant context automatically loaded:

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

The AI doesn't just see code. It sees the decisions that shaped the code.

### 4. Cross-Contributor Synchronization

Because decisions live in the repository:
- Pull requests can include decision updates
- Code review includes decision review
- Forks carry full context
- New contributors inherit institutional knowledge instantly

```bash
git clone project
# Contributor now has:
# - All code
# - All decision history
# - All context AI needs
# - Full institutional memory
```

---

## The Compound Effect

| Session | Without Accrete                             | With Accrete                                                |
| ------- | ------------------------------------------- | ----------------------------------------------------------- |
| 1       | Explain architecture from scratch           | AI reads ADRs, understands patterns                         |
| 2       | Re-explain architecture                     | AI remembers, asks clarifying questions                     |
| 3       | Re-explain again, make redundant decision   | AI references prior decisions, suggests consistent approach |
| 10      | Still explaining basics                     | AI operates as informed team member                         |
| 50      | Knowledge scattered, inconsistent decisions | Compound knowledge, consistent evolution                    |

**The math is simple:**
- Traditional: Each session costs ~same context-building effort
- Accrete: Each session benefits from all prior sessions

Over time, the gap becomes insurmountable. Teams using compound knowledge don't just move faster  they move *increasingly* faster.

---

## Design Principles

### 1. Repository-Native
No external services. No databases to manage. No subscriptions to maintain. Everything lives in version control, goes where your code goes.

### 2. AI-First, Human-Readable
Templates optimized for AI parsing while remaining clear for human review. Structured enough for machines, narrative enough for people.

### 3. Layered Context
Not everything is relevant all the time. Accrete provides intelligent context injection based on what you're working on.

### 4. Decision Lifecycle
Decisions aren't permanent. They can be proposed, accepted, deprecated, or superseded. The history remains, but the current state is clear.

### 5. Spec-Kit Compatible
Works with existing spec-driven workflows. Enhances rather than replaces your current process.

---

## What Accrete Is Not

- **Not a wiki replacement** It's for decisions, not documentation
- **Not a project management tool** It's for knowledge, not tasks
- **Not a database** It's files in your repo
- **Not proprietary** It's open source, MIT licensed
- **Not opinionated about AI** Works with Claude, GPT, Gemini, or any future model

---

## The Name

**Accrete** *to grow or accumulate gradually*

In astronomy, accretion is how planets form: particles collect, gravity increases, more particles collect. Each addition makes the next addition more likely.

That's compound knowledge. Each decision documented makes the next decision easier. Each context preserved makes future sessions more productive. The knowledge doesn't just persist  it *accretes*.

---

## Getting Started

```bash
# Initialize Accrete in your repository
npx accrete init

# Create your first decision records
npx accrete decide --type architecture "Why PostgreSQL?"
npx accrete decide --type product "Target user persona"
npx accrete decide --type strategy "Vision statement"

# Configure spec-kit integration
npx accrete setup-speckit

# Start a session with full context
/accrete.context
```

---

## Technical Architecture

Accrete follows a **local-first, repository-native** architecture. Unlike cloud-dependent solutions, everything runs on your machine and lives in your repository.

```
┌────────────────────────────────────┐     ┌────────────────────────────┐
│       AI Coding Assistants         │     │     accrete-web (React)    │
│  (Claude Code, Cursor, Windsurf)   │     │   Decision Dashboard UI    │
└────────────────┬───────────────────┘     └─────────────┬──────────────┘
                 │ MCP Protocol                          │ HTTP/WebSocket
                 └───────────────────┬───────────────────┘
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        accrete-server (FastAPI)                         │
│                    Local API + MCP Server Combined                      │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                         API Routes                                │  │
│  │  MCP Tools          REST API            WebSocket                 │  │
│  │  /accrete.*         /api/decisions      Real-time sync            │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                      Services Layer                               │  │
│  │  ┌────────────────┐  ┌────────────────┐  ┌──────────────────┐    │  │
│  │  │ Context        │  │ Search         │  │ Decision         │    │  │
│  │  │ Injection      │  │ - Hybrid       │  │ Lifecycle        │    │  │
│  │  │ - Pattern      │  │ - Semantic     │  │ - Create         │    │  │
│  │  │ - Relevance    │  │ - Keyword      │  │ - Supersede      │    │  │
│  │  │ - Session      │  │ - Reranking    │  │ - Deprecate      │    │  │
│  │  └────────────────┘  └────────────────┘  └──────────────────┘    │  │
│  └──────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
                                     │
             ┌───────────────────────┴───────────────────────┐
             ▼                                               ▼
┌───────────────────────────┐               ┌───────────────────────────┐
│   ChromaDB (Local)        │               │   .decisions/ (Git)       │
│   Semantic Vector Index   │               │   Source of Truth         │
│                           │               │                           │
│   - Decision embeddings   │     sync      │   ├── sdr/                │
│   - Hybrid search index   │  ◄──────────► │   ├── pdr/                │
│   - Query optimization    │               │   ├── adr/                │
│                           │               │   └── templates/          │
│   .accrete/chroma/        │               │                           │
└───────────────────────────┘               └───────────────────────────┘
```

### Key Architectural Decisions

**1. ChromaDB for Local Vector Search**

Unlike cloud-hosted solutions (Pinecone, Supabase), ChromaDB runs entirely on your machine:
- No API keys or subscriptions required
- Full offline capability
- Data never leaves your machine
- Persists in `.accrete/chroma/` (gitignored)
- Rebuilds automatically from `.decisions/` on any machine

**2. Hybrid Search Strategy**

Inspired by production RAG systems, Accrete combines:
- **Semantic search**: Vector similarity for conceptual matching
- **Keyword search**: Full-text for exact terms and identifiers
- **Relevance reranking**: Cross-encoder for result optimization

```python
# Search prioritizes decisions by:
# 1. Semantic relevance (what you mean)
# 2. Keyword matches (what you said)
# 3. Recency and status (active > deprecated)
# 4. Layer context (architecture when coding, strategy when planning)
```

**3. MCP-First AI Integration**

The MCP (Model Context Protocol) server provides:
- Lightweight HTTP interface (~50MB vs cloud dependencies)
- Server-Sent Events for streaming responses
- Lazy initialization for fast startup
- Graceful degradation when search unavailable

**4. Git as Source of Truth**

ChromaDB is a cache, not storage:
- Decisions live in markdown files under version control
- Index rebuilds from source on `accrete sync`
- Clone includes all knowledge, index rebuilds locally
- No vendor lock-in, no data migration needed

---

## Roadmap

### Phase 1: Foundation ✓
- [x] Decision record templates (ADR, PDR, SDR)
- [ ] CLI for decision management (`accrete init`, `accrete decide`)
- [ ] Basic spec-kit integration
- [ ] Context injection for Claude Code

### Phase 2: Intelligence (ChromaDB)
- [ ] Local ChromaDB integration for semantic indexing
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
- [ ] Decision lifecycle management UI (create, supersede, deprecate)
- [ ] Real-time sync with `.decisions/` directory
- [ ] Decision graph showing cross-references and dependencies

### Phase 5: Ecosystem
- [ ] GitHub Actions for decision validation
- [ ] IDE extensions (VS Code, JetBrains)
- [ ] Multi-model AI support
- [ ] Enterprise features (SSO, audit logs)

---

## Contributing

Accrete is open source under the MIT license. We welcome contributions of all kinds:

- **Decision templates** for specific domains
- **Integrations** with other spec-driven tools
- **Documentation** and examples
- **Bug reports** and feature requests

---

## The Future We're Building

Imagine onboarding a new developer - human or AI - who instantly understands:
- Why the architecture is shaped this way
- What product hypotheses you're testing
- What strategic constraints you're operating under
- What mistakes the team has already made and learned from

Imagine every AI session starting not from zero, but from the accumulated wisdom of every session before it.

Imagine decisions that compound - each one making the next one easier, faster, more consistent.

**That's Accrete. That's compound knowledge. That's the future of AI-native development.**

---

*"The best time to document a decision was when you made it. The second best time is now."*
