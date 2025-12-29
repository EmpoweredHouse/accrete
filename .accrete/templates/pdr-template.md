---
type: pdr
number: NNN
title: "Decision Title"
status: proposed
date: YYYY-MM-DD
authors:
  - "Author Name"
supersedes:
superseded_by:
tags:
  - tag1
  - tag2
---

# PDR-NNN: Decision Title

## Product Context

Describe the product forces at play. Include:

- What user need or market opportunity are we addressing?
- What are the business constraints (budget, timeline, resources)?
- What user research or data informed this decision?
- What is the competitive landscape?

> **Tip**: Ground this in user needs and business objectives, not technical preferences.

## Decision

State the decision in active voice:

**We will [action].**

Explain the key aspects of the decision:

- What product direction are we taking?
- Who is the target user segment?
- What is the expected user experience?

## User Impact

### Target Users

- Primary: [User segment most affected]
- Secondary: [Other affected user segments]

### Experience Changes

- **Before**: How users currently experience this
- **After**: How the experience will change
- **Transition**: How existing users will migrate

### Migration Path

For existing users:

1. Step 1: What happens first
2. Step 2: What happens next
3. Step 3: Final state

## Success Metrics

| Metric | Current | Target | Timeline |
|--------|---------|--------|----------|
| [KPI 1] | X | Y | Q1 2025 |
| [KPI 2] | X% | Y% | Q2 2025 |
| [KPI 3] | X | Y | Q3 2025 |

### Leading Indicators

- Indicator 1: Early signal that we're on track
- Indicator 2: Early signal that we're on track

### Lagging Indicators

- Indicator 1: Long-term success measure
- Indicator 2: Long-term success measure

## Alternatives Considered

### Alternative 1: [Name]

Brief description of this alternative approach.

- **Pros**:
  - Advantage 1
  - Advantage 2
- **Cons**:
  - Disadvantage 1
  - Disadvantage 2
- **Why rejected**: Explain why this option was not chosen

### Alternative 2: [Name]

Brief description of this alternative approach.

- **Pros**:
  - Advantage 1
  - Advantage 2
- **Cons**:
  - Disadvantage 1
  - Disadvantage 2
- **Why rejected**: Explain why this option was not chosen

## Related Decisions

- [SDR-NNN](../sdr/SDR-NNN-title.md) - Strategic context that drove this decision
- [ADR-NNN](../adr/ADR-NNN-title.md) - Architecture decisions this enables
- [PDR-NNN](./PDR-NNN-title.md) - Related product decision

---

## Validation Checklist

Before submitting this PDR, verify:

- [ ] Title is concise and descriptive
- [ ] Product context explains user needs clearly
- [ ] User impact section is complete
- [ ] Success metrics are measurable and time-bound
- [ ] At least 2 alternatives were considered
- [ ] Related decisions are linked (if applicable)
- [ ] YAML frontmatter is complete
- [ ] Status is set correctly (proposed/accepted)
