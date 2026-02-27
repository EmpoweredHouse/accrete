# Benchmark Corpus Authoring

A corpus directory contains:

- `corpus.json` manifest
- `tasks/*.json` task definitions

## Task Schema Essentials

Each task must include:

- `id`
- `instanceId`
- `category` (`bug-fix|feature|refactoring|onboarding`)
- `title`
- `issueDescription`
- `codebaseRef.repo`
- `codebaseRef.ref`
- `testCommand`
- `failToPassTests` (minimum 1 item)

Optional fields:

- `codebaseRef.setupCommand`
- `testResultFormat` (`junit|json|tap`)
- `decisionRefs`
- `difficulty`

## Usage

Run default corpus:

```bash
accrete benchmark run
```

Run a custom corpus:

```bash
accrete benchmark run --corpus ./my-corpus
```

Filter categories:

```bash
accrete benchmark run --category bug-fix,feature
```

List corpus tasks:

```bash
accrete benchmark list --corpus ./my-corpus
```
