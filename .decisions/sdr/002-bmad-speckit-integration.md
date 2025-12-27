---
type: sdr
number: 002
title: "BMAD and Spec-Kit Integration Strategy"
status: accepted
date: 2025-12-27
authors:
  - "Accrete Team"
supersedes:
superseded_by:
tags:
  - integration
  - agents
  - workflow
  - bmad
  - speckit
---

# SDR-002: BMAD and Spec-Kit Integration Strategy

## Business Context

Accrete's value proposition—compound knowledge through decision records—is only realized when AI assistants actually consume and apply that knowledge. Currently:

- **Generic AI assistants** lack domain expertise and don't know which decisions to consult
- **Decision records exist** but require manual injection into every session
- **Spec-Kit workflows** (specify → plan → implement) don't automatically leverage decision history
- **BMAD-METHOD** offers proven specialized agents but requires separate installation

The opportunity: Create **decision-aware AI personas** that automatically load relevant context, turning Accrete from a passive knowledge store into an active intelligence layer.

## Strategic Options

### Option A: Full BMAD Adoption

Require users to install BMAD-METHOD and provide Accrete as a plugin/module.

**Implications**:
- Resource requirements: Minimal development, leverage existing BMAD infrastructure
- Timeline expectations: 2-4 weeks for integration
- Risk profile: High dependency on external project; BMAD v6 still in alpha
- Expected outcomes: Full agent ecosystem but coupled to BMAD's roadmap

### Option B: Standalone Agents (BMAD-Inspired)

Create lightweight, BMAD-inspired agent personas that work natively with Claude Code—no BMAD installation required.

**Implications**:
- Resource requirements: Moderate development, create 3-5 agent slash commands
- Timeline expectations: 1-2 weeks for core agents
- Risk profile: Low dependency; full control over implementation
- Expected outcomes: Repository-native agents that travel with `git clone`

### Option C: Dual-Track Integration

Build standalone agents first, then create optional BMAD bridge for teams already using BMAD.

**Implications**:
- Resource requirements: Higher initial investment, phased approach
- Timeline expectations: 2-3 weeks for standalone, additional 2 weeks for bridge
- Risk profile: Medium; manages both paths
- Expected outcomes: Maximum flexibility, serves both user bases

## Decision

**We will pursue Option C: Dual-Track Integration.**

Rationale:

- **Repository-native philosophy**: Standalone agents align with Accrete's core principle that everything should travel with `git clone`
- **Progressive enhancement**: Start simple (Option B), expand later (Option A bridge)
- **User choice**: Teams using BMAD get enhanced agents; teams without BMAD get full functionality
- **Risk mitigation**: Not dependent on BMAD's alpha stability for core features

We're explicitly choosing NOT to:
- Require BMAD installation for basic agent functionality
- Wait for BMAD v6 stable release before shipping agents
- Build all 12+ BMAD agents initially (focus on Core 3)

## Alignment

### Mission Alignment

How this decision supports Accrete's mission:

- **Compound knowledge activation**: Agents make decision records actionable, not just archival
- **Repository-native**: Agent definitions stored in repo, no external dependencies
- **AI-first design**: Agents optimized for AI consumption of decision context

### Values Alignment

How this decision reflects organizational values:

- **Open source first**: All agent code MIT licensed, no proprietary lock-in
- **Simplicity**: Start with 3 core agents, expand based on user needs
- **Evidence-based**: Agent behavior guided by documented decisions, not assumptions

### Strategic Goals

Which strategic goals this advances:

| Goal | How This Decision Contributes |
|------|-------------------------------|
| Compound Knowledge | Agents automatically inject decision context into every session |
| Spec-First Development | Agents integrate with SpecKit workflow phases |
| AI-Native Development | Purpose-built personas for AI-assisted development |
| Community Adoption | Lower barrier to entry with standalone agents |

## Success Metrics

| Metric | Baseline | Target | Timeline |
|--------|----------|--------|----------|
| Agent activation rate | 0% | 30% of Accrete users | 3 months |
| Decision references per session | 0 | 3+ per agent session | 3 months |
| Context injection accuracy | N/A | 90% relevant decisions loaded | 6 months |
| BMAD bridge adoption | 0% | 10% of BMAD users | 6 months |

### Key Milestones

- **Week 1**: Core 3 agents implemented (Architect, PM, DEV)
- **Week 2**: Decision creation commands (`/accrete.new-adr`, `/accrete.new-pdr`)
- **Week 3**: SpecKit integration tested and documented
- **Month 2**: BMAD bridge for existing BMAD installations
- **Month 3**: Additional agents based on user feedback

## Downstream Impact

### Product Decisions Enabled

This strategic decision enables the following product directions:

- PDR: Agent customization UI in web dashboard
- PDR: Agent analytics and usage tracking
- PDR: Party mode for multi-agent collaboration

### Architecture Decisions Enabled

This strategic decision enables the following technical directions:

- ADR: Agent slash command file format specification
- ADR: Context injection protocol for decision loading
- ADR: Agent configuration schema (`.accrete/agents.yml`)

### Organizational Changes

- Documentation: Agent usage guides and tutorials
- Community: Discord channel for agent feedback
- Roadmap: Agent-first feature prioritization

## Related Decisions

- [SDR-001](./001-vision-statement.md) - Accrete vision and compound knowledge philosophy
- [PDR-001](../pdr/PDR-001-decision-record-templates.md) - Decision record template design

---

## Validation Checklist

Before submitting this SDR, verify:

- [x] Title is concise and descriptive
- [x] Business context explains the strategic situation
- [x] At least 3 strategic options were evaluated
- [x] Decision rationale is clear and compelling
- [x] Alignment with mission, values, and goals is documented
- [x] Success metrics are measurable and time-bound
- [x] Downstream impact on product and architecture is considered
- [x] Related decisions are linked (if applicable)
- [x] YAML frontmatter is complete
- [x] Status is set correctly (accepted)
