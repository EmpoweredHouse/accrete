---
type: adr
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

# ADR-NNN: Decision Title

## Context

Describe the technical forces at play. Include:

- What problem or challenge are we addressing?
- What are the constraints (technical, timeline, resource)?
- What requirements must be met?
- What is the current state that led to this decision?

> **Tip**: Provide enough background that someone reading this 6+ months later can understand the situation without additional context.

## Decision

State the decision in active voice:

**We will [action].**

Explain the key aspects of the decision:

- What specifically are we doing?
- How will it work at a high level?
- What are the key implementation details?

## Consequences

### Positive

- Benefit 1: Description of positive outcome
- Benefit 2: Description of positive outcome
- Benefit 3: Description of positive outcome

### Negative

- Drawback 1: Description of negative consequence and any mitigation
- Drawback 2: Description of negative consequence and any mitigation

### Neutral

- Trade-off 1: Description of neutral impact or trade-off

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
- [PDR-NNN](../pdr/PDR-NNN-title.md) - Product decision this supports
- [ADR-NNN](./ADR-NNN-title.md) - Related architecture decision

---

## Validation Checklist

Before submitting this ADR, verify:

- [ ] Title is concise and descriptive
- [ ] Context explains the "why" clearly
- [ ] Decision is stated in active voice
- [ ] At least 2 alternatives were considered
- [ ] Consequences include both positive and negative
- [ ] Related decisions are linked (if applicable)
- [ ] YAML frontmatter is complete
- [ ] Status is set correctly (proposed/accepted)
