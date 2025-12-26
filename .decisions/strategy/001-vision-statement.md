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

### 2. Spec-Kit Integration

Accrete integrates seamlessly with GitHub's spec-kit workflow:

```
/accrete.context    � Inject relevant decisions into current session
/accrete.decide     � Create new decision record with full context
/accrete.supersede  � Update decision with new learning
/accrete.query      � Search decision history with natural language
```

When you run `/speckit.specify`, Accrete automatically surfaces relevant prior decisions. When `/speckit.implement` encounters an architectural choice, it checks existing ADRs before proposing alternatives.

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

## Roadmap

### Phase 1: Foundation
- [ ] Decision record templates (ADR, PDR, SDR)
- [ ] CLI for decision management
- [ ] Basic spec-kit integration
- [ ] Context injection for Claude Code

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
- [ ] IDE extensions
- [ ] GitHub Actions integration
- [ ] Multi-model AI support
- [ ] Enterprise features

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
