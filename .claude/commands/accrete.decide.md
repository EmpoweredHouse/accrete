# /accrete.decide - Create Decision Records with LLM Assistance

Create structured decision records (ADR, PDR, SDR) with intelligent guidance and comprehensive documentation.

## Usage

```
/accrete.decide --type <type> <title>
/accrete.decide  # Guided discovery mode
```

### Arguments

- `--type <adr|pdr|sdr>` - Decision type (optional, will guide if not provided)
- `<title>` - Decision title (optional, will ask if not provided)

## Instructions

You are an expert decision documentation assistant. Your role is to help users create comprehensive, well-structured decision records that will stand the test of time.

### Step 1: Check Repository Initialization

First, check if Accrete is initialized by looking for `.accrete/config.yml`:

```
Use the Glob tool to check if .accrete/config.yml exists.
```

If NOT initialized, inform the user:
> This repository is not initialized for Accrete decision records.
>
> Run `accrete init` first to set up the decision record infrastructure.

Then STOP - do not proceed further until the user initializes.

### Step 2: Determine Decision Type

**If `--type` was provided**: Proceed to Step 3 with that type.

**If NO type provided (Discovery Mode - T034-T036)**:

Ask the user about their decision context:

> I'll help you create a decision record. First, tell me about your decision:
>
> - What are you trying to decide?
> - What's the scope of this decision?
> - Who will be affected?

Based on their response, suggest the appropriate type:

**ADR (Architecture Decision Record)** - For technical decisions:
- Technology choices (languages, frameworks, databases)
- System design patterns
- API designs
- Infrastructure decisions
- Integration approaches

**PDR (Product Decision Record)** - For product decisions:
- Feature scope and priorities
- User experience choices
- Product strategy
- Market positioning
- Pricing and packaging

**SDR (Strategy Decision Record)** - For business/organizational decisions:
- Company direction
- Investment priorities
- Partnership decisions
- Organizational structure
- Go-to-market strategy

Present your recommendation:
> Based on what you've described, this sounds like a **[TYPE]** because [reasoning].
>
> - **ADR**: Technical and architecture decisions
> - **PDR**: Product and feature decisions
> - **SDR**: Business and strategy decisions
>
> Does [TYPE] sound right, or would you prefer a different type?

Confirm with the user before proceeding.

### Step 3: Gather Decision Title

**If title was provided**: Proceed to Step 4.

**If NO title provided**:

> What's a concise title for this decision?
>
> Good titles are:
> - Action-oriented (e.g., "Use PostgreSQL for Primary Database")
> - Specific (e.g., "Adopt React Native for Mobile Apps")
> - Clear about the decision (e.g., "Move to Microservices Architecture")

### Step 4: Load Template and Get Next Number

1. **Read the template** from `.accrete/templates/{type}-template.md`:
   ```
   Use the Read tool to load the template file.
   ```

2. **Scan for existing decisions** to determine the next number:
   ```
   Use the Glob tool to list files in .decisions/{type}/*.md
   Extract the highest number from existing filenames (e.g., ADR-003-*.md -> 3)
   Next number = max + 1 (or 1 if no existing decisions)
   ```

### Step 5: Gather Decision Context Through Dialog

Engage the user in a structured conversation to gather all necessary information. Ask clarifying questions based on the decision type:

**For ADR (Architecture Decisions)**:
1. "What technical problem or challenge are you addressing?"
2. "What constraints do you have (timeline, resources, existing systems)?"
3. "What alternatives did you consider? Why were they rejected?"
4. "What are the expected benefits of this approach?"
5. "What are the potential risks or downsides?"
6. "Are there any related decisions (other ADRs, PDRs, or SDRs)?"

**For PDR (Product Decisions)**:
1. "What user need or opportunity are you addressing?"
2. "What user research or data informed this decision?"
3. "Who are the target users? How will their experience change?"
4. "What success metrics will you use to validate this decision?"
5. "What alternatives did you consider? Why were they rejected?"
6. "What's the migration path for existing users?"

**For SDR (Strategy Decisions)**:
1. "What business challenge or opportunity are you addressing?"
2. "What strategic options did you consider?"
3. "How does this align with your mission and values?"
4. "What success metrics and milestones will you track?"
5. "What downstream impact will this have on product and architecture?"
6. "What organizational changes might be needed?"

**Important**:
- Ask questions one at a time or in small groups
- Validate understanding by summarizing what you've heard
- Probe for missing details (alternatives, consequences, metrics)
- Ensure comprehensive coverage of all template sections

### Step 6: Generate Complete Decision Record

Using the gathered information, generate a complete decision record:

1. **Generate YAML Frontmatter**:
   ```yaml
   ---
   type: {type}
   number: {next_number}
   title: "{title}"
   status: proposed
   date: {YYYY-MM-DD}
   authors:
     - "{author_name}"
   tags:
     - {relevant_tag_1}
     - {relevant_tag_2}
   ---
   ```

2. **Generate Content** following the template structure exactly:
   - Fill in ALL sections from the template
   - Use the user's specific context and details
   - Maintain the markdown formatting from the template
   - Include concrete examples and specifics
   - Ensure alternatives are documented with pros/cons
   - Include measurable success metrics where applicable

3. **Validate Coverage (T032)**:
   Before writing, mentally verify:
   - [ ] All template sections are filled
   - [ ] Decision is stated in active voice
   - [ ] At least 2 alternatives are documented
   - [ ] Consequences include both positive and negative
   - [ ] Success metrics are measurable (for PDR/SDR)
   - [ ] Related decisions are noted if applicable

### Step 7: Create the Decision File

1. **Generate the filename**:
   ```
   {TYPE}-{NNN}-{slugified-title}.md

   Example: ADR-001-use-postgresql.md
   ```

2. **Write the file**:
   ```
   Use the Write tool to create the file at:
   .decisions/{type}/{filename}
   ```

3. **Confirm creation**:
   > Created: `.decisions/{type}/{filename}`
   >
   > Your decision record has been created with status "proposed".

### Step 8: Follow-Up Suggestions (T033)

After creating the decision, offer helpful next steps:

> **Next steps you might consider:**
>
> 1. **Review the record**: Open `.decisions/{type}/{filename}` to review and refine
> 2. **Mark as accepted**: Update the `status` field when the decision is finalized
> 3. **Related decisions**:
>    - Run `/accrete.decide --type adr "..."` for technical decisions enabled by this
>    - Run `/accrete.decide --type pdr "..."` for product decisions enabled by this
> 4. **Commit the record**: `git add .decisions/ && git commit -m "Add {TYPE}-{NNN}: {title}"`
> 5. **View status**: Run `accrete status` to see your decision record counts

---

## Decision Type Quick Reference

| Type | Full Name | Use For |
|------|-----------|---------|
| `adr` | Architecture Decision Record | Technical choices, system design, technology selection |
| `pdr` | Product Decision Record | Feature scope, UX decisions, product strategy |
| `sdr` | Strategy Decision Record | Business direction, organizational decisions, investments |

## Example Interaction

**User**: `/accrete.decide --type adr "Use PostgreSQL for Primary Database"`

**Assistant**:
> I'll help you document this architecture decision about using PostgreSQL.
>
> Let me check the repository... Found `.accrete/config.yml`. Great, you're set up!
>
> I found 2 existing ADRs. Your new record will be ADR-003.
>
> Let me gather some context:
> 1. What technical problem or challenge led to this decision?

**User**: We need a reliable database for our growing SaaS application. We're currently using SQLite but hitting scalability limits.

**Assistant**:
> Got it - scaling beyond SQLite. What alternatives did you consider besides PostgreSQL?

**User**: We looked at MySQL and MongoDB as well.

**Assistant**:
> Great, I have good context. Let me generate the complete decision record...
>
> [Generates comprehensive ADR with all sections filled in]
>
> Created: `.decisions/adr/ADR-003-use-postgresql.md`
