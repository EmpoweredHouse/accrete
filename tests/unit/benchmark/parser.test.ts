import { describe, expect, it } from 'vitest';
import { evaluateTestOutcomes, parseTestResults } from '../../../src/services/benchmark/parser.js';

describe('benchmark parser', () => {
  it('parses TAP output', async () => {
    const results = await parseTestResults('ok 1 - should pass\nnot ok 2 - should fail', 'tap');
    expect(results).toHaveLength(2);
    expect(results[0].passed).toBe(true);
    expect(results[1].passed).toBe(false);
  });

  it('parses TAP benchmark task ids', async () => {
    const results = await parseTestResults('ok 1 - benchmark::sanity\nnot ok 2 - benchmark::task-01', 'tap');
    expect(results[1].testName).toBe('benchmark::task-01');
    expect(results[1].passed).toBe(false);
  });

  it('rejects JSON payloads polluted by non-json prefixes', async () => {
    await expect(parseTestResults('stderr: warning\\n{\"files\":[]}', 'json')).rejects.toThrow();
  });

  it('evaluates resolved outcome with no regressions', () => {
    const baseline = [
      { testName: 'A', passed: false },
      { testName: 'B', passed: true },
    ];
    const patched = [
      { testName: 'A', passed: true },
      { testName: 'B', passed: true },
    ];

    const evaluated = evaluateTestOutcomes(baseline, patched, ['A']);
    expect(evaluated.resolved).toBe(true);
    expect(evaluated.status).toBe('resolved');
  });

  it('flags regression when baseline pass test fails', () => {
    const baseline = [
      { testName: 'A', passed: false },
      { testName: 'B', passed: true },
    ];
    const patched = [
      { testName: 'A', passed: true },
      { testName: 'B', passed: false },
    ];

    const evaluated = evaluateTestOutcomes(baseline, patched, ['A']);
    expect(evaluated.status).toBe('regression');
    expect(evaluated.regressionCount).toBe(1);
  });
});
