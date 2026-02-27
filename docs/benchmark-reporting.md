# Benchmark Reporting

## ROI Report

Generate a stakeholder-focused ROI summary from the latest run:

```bash
accrete benchmark report
```

Generate JSON output for dashboard pipelines:

```bash
accrete benchmark report --format json
```

Optional projection controls:

- `--team-size <n>` defaults to `5`
- `--hourly-rate <n>` defaults to `75`

ROI report artifacts are written to:

- `.benchmarks/reports/roi-{runId}.md`
- `.benchmarks/reports/roi-{runId}.json`

## Trend Analysis

Analyze recent benchmark deltas:

```bash
accrete benchmark trend --runs 10
```

JSON output:

```bash
accrete benchmark trend --runs 10 --format json
```

Trend output includes direction, slope, EWMA, and anomaly flags.
