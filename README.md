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
  <a href="#how-it-works">How It Works</a> •
  <a href="#features">Features</a> •
  <a href="#roadmap">Roadmap</a> •
  <a href="#contributing">Contributing</a>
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

```bash
# Initialize Accrete in your repository
npx accrete init

# Create your first decision records
npx accrete decide --type architecture "Why PostgreSQL?"
npx accrete decide --type product "Target user persona"
npx accrete decide --type strategy "Vision statement"

# Inject context into your AI session
/accrete.context
```

---

## How It Works

### 📁 Structured Decision Records

Three layers of decisions, version-controlled alongside your code:

```
.decisions/
├── 📋 strategy/
│   ├── 001-vision-statement.md
│   ├── 002-competitive-positioning.md
│   └── 003-go-to-market-approach.md
├── 📦 product/
│   ├── 001-freemium-pricing-model.md
│   ├── 002-mobile-first-approach.md
│   └── 003-target-persona-definition.md
└── 🏗️ architecture/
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

### 🔌 Slash Commands

```
/accrete.context    →  Inject relevant decisions into current session
/accrete.decide     →  Create new decision record with full context
/accrete.supersede  →  Update decision with new learning
/accrete.query      →  Search decision history with natural language
```

---

## Features

| Feature                    | Description                                   |
| -------------------------- | --------------------------------------------- |
| 📝 **Decision Templates**   | ADRs, PDRs, SDRs with consistent structure    |
| 🔍 **Context Injection**    | Automatically surface relevant decisions      |
| 🔄 **Decision Lifecycle**   | Proposed → Accepted → Deprecated → Superseded |
| 🌳 **Repository-Native**    | No external services, everything in git       |
| 🤖 **AI-First**             | Structured for machines, readable for humans  |
| 🔗 **Spec-Kit Integration** | Works with existing spec-driven workflows     |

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

| Requirement  | Version                         |
| ------------ | ------------------------------- |
| Node.js      | ≥18.0.0                         |
| Git          | Any recent version              |
| AI Assistant | Claude, GPT, Gemini, or any LLM |

---

## Roadmap

### Phase 1: Foundation
- [ ] Decision record templates (ADR, PDR, SDR)
- [ ] CLI for decision management
- [ ] Basic context injection
- [ ] Claude Code integration

### Phase 2: Intelligence
- [ ] Semantic search across decisions
- [ ] Automatic relevance detection
- [ ] Decision conflict detection
- [ ] Deprecation suggestions

### Phase 3: Collaboration
- [ ] PR templates with decision context
- [ ] Decision review workflows
- [ ] Cross-repository decision linking
- [ ] Team knowledge metrics

### Phase 4: Ecosystem
- [ ] IDE extensions (VS Code, JetBrains)
- [ ] GitHub Actions integration
- [ ] Multi-model AI support
- [ ] Enterprise features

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
- 🔌 Integrations with other spec-driven tools
- 📚 Documentation and examples
- 🐛 Bug reports and feature requests

---

## License

MIT © 2026

---

<p align="center">
  <em>"The best time to document a decision was when you made it.<br>The second best time is now."</em>
</p>
