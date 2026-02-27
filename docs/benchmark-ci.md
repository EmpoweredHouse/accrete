# Benchmark CI Integration

## Headless JSON Mode

Use machine-readable output in CI:

```bash
accrete benchmark run --output json --threshold-delta 15 --threshold-rate 50
```

Exit codes:

- `0`: run completed and thresholds passed
- `1`: run completed but threshold checks failed
- `2`: execution failed (configuration/runtime error)

## Progress Event JSONL

When `--output json` is enabled, progress events are emitted as JSON lines:

```json
{"event":"task_start","taskId":"task-001","condition":"vanilla","progress":{"current":1,"total":20}}
```

```json
{"event":"task_complete","taskId":"task-001","condition":"accrete","status":"resolved","progress":{"current":1,"total":20}}
```

```json
{"event":"run_complete","runId":"<uuid>","aggregate":{"totalTasks":20}}
```

## Artifact Strategy

Commit benchmark history in repository-native storage:

- `.benchmarks/results.jsonl`
- `.benchmarks/reports/roi-*.md`
- `.benchmarks/reports/roi-*.json`
