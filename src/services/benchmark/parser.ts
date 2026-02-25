import type {
  TaskResultStatus,
  TestResult,
  TestResultFormat,
} from '../../models/benchmark.js';

export interface ParsedEvaluation {
  failToPassResults: TestResult[];
  passToPassResults: TestResult[];
  regressionCount: number;
  resolved: boolean;
  status: TaskResultStatus;
}

interface GenericCase {
  name: string;
  passed: boolean;
  duration?: number;
  error?: string;
}

async function importDynamic(specifier: string): Promise<unknown> {
  return import(specifier);
}

function parseJUnitFallback(xml: string): GenericCase[] {
  const cases: GenericCase[] = [];
  const testcaseRegex = /<testcase\b([^>]*)>([\s\S]*?)<\/testcase>|<testcase\b([^>]*)\/>/g;
  for (const match of xml.matchAll(testcaseRegex)) {
    const attrs = match[1] ?? match[3] ?? '';
    const body = match[2] ?? '';
    const nameMatch = attrs.match(/name="([^"]+)"/);
    const classMatch = attrs.match(/classname="([^"]+)"/);
    const timeMatch = attrs.match(/time="([^"]+)"/);
    const failureMatch = body.match(/<failure[^>]*>([\s\S]*?)<\/failure>/);
    const errorMatch = body.match(/<error[^>]*>([\s\S]*?)<\/error>/);

    const name = `${classMatch?.[1] ? `${classMatch[1]}.` : ''}${nameMatch?.[1] ?? 'unknown'}`;
    const failed = Boolean(failureMatch || errorMatch);

    cases.push({
      name,
      passed: !failed,
      duration: timeMatch?.[1] ? Number(timeMatch[1]) * 1000 : undefined,
      error: failureMatch?.[1]?.trim() || errorMatch?.[1]?.trim(),
    });
  }
  return cases;
}

async function parseJUnit(xml: string): Promise<GenericCase[]> {
  try {
    const module = await importDynamic('fast-xml-parser') as { XMLParser?: new () => { parse: (v: string) => unknown } };
    if (!module.XMLParser) {
      return parseJUnitFallback(xml);
    }

    const parser = new module.XMLParser();
    const parsed = parser.parse(xml) as Record<string, unknown>;

    const root = (parsed.testsuites ?? parsed.testsuite) as Record<string, unknown> | undefined;
    if (!root) {
      return parseJUnitFallback(xml);
    }

    const suitesRaw = (root.testsuite ?? [root]) as unknown;
    const suites = Array.isArray(suitesRaw) ? suitesRaw : [suitesRaw];
    const cases: GenericCase[] = [];

    for (const suite of suites) {
      const suiteObj = suite as Record<string, unknown>;
      const testcaseRaw = suiteObj.testcase as unknown;
      const testcases = Array.isArray(testcaseRaw) ? testcaseRaw : testcaseRaw ? [testcaseRaw] : [];
      for (const testcase of testcases) {
        const tc = testcase as Record<string, unknown>;
        const failure = tc.failure;
        const error = tc.error;
        cases.push({
          name: `${tc.classname ? `${String(tc.classname)}.` : ''}${String(tc.name ?? 'unknown')}`,
          passed: !failure && !error,
          duration: tc.time ? Number(tc.time) * 1000 : undefined,
          error: failure ? String((failure as Record<string, unknown>)['#text'] ?? failure) : error ? String((error as Record<string, unknown>)['#text'] ?? error) : undefined,
        });
      }
    }

    return cases.length > 0 ? cases : parseJUnitFallback(xml);
  } catch {
    return parseJUnitFallback(xml);
  }
}

function parseJsonResults(jsonText: string): GenericCase[] {
  const payload = JSON.parse(jsonText) as Record<string, unknown>;

  const directCases = payload.testResults as unknown;
  if (Array.isArray(directCases)) {
    return directCases.map((entry: unknown) => {
      const obj = entry as Record<string, unknown>;
      const fullName = String(obj.fullName ?? obj.name ?? 'unknown');
      const status = String(obj.status ?? 'failed');
      const duration = typeof obj.duration === 'number' ? obj.duration : undefined;
      return {
        name: fullName,
        passed: status === 'passed',
        duration,
        error: status === 'passed' ? undefined : String(obj.failureMessages ?? obj.error ?? 'failed'),
      };
    });
  }

  const files = payload.files as unknown;
  if (Array.isArray(files)) {
    const cases: GenericCase[] = [];
    for (const file of files) {
      const fileObj = file as Record<string, unknown>;
      const tests = fileObj.tests as unknown;
      if (!Array.isArray(tests)) {
        continue;
      }
      for (const test of tests) {
        const testObj = test as Record<string, unknown>;
        const suite = String(fileObj.name ?? 'suite');
        const name = `${suite}.${String(testObj.name ?? 'unknown')}`;
        const passed = String(testObj.result?.toString?.() ?? testObj.status ?? '') === 'pass' ||
          String(testObj.status ?? '') === 'passed';
        cases.push({
          name,
          passed,
          duration: typeof testObj.duration === 'number' ? testObj.duration : undefined,
          error: passed ? undefined : String(testObj.error ?? 'failed'),
        });
      }
    }
    return cases;
  }

  return [];
}

function parseTapResults(text: string): GenericCase[] {
  const cases: GenericCase[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('ok ')) {
      cases.push({ name: trimmed.replace(/^ok\s+\d+\s*-?\s*/, ''), passed: true });
    }
    if (trimmed.startsWith('not ok ')) {
      cases.push({ name: trimmed.replace(/^not ok\s+\d+\s*-?\s*/, ''), passed: false, error: trimmed });
    }
  }
  return cases;
}

export async function parseTestResults(raw: string, format: TestResultFormat): Promise<TestResult[]> {
  let parsed: GenericCase[] = [];
  if (format === 'junit') {
    parsed = await parseJUnit(raw);
  } else if (format === 'json') {
    parsed = parseJsonResults(raw);
  } else {
    parsed = parseTapResults(raw);
  }

  return parsed.map(entry => ({
    testName: entry.name,
    passed: entry.passed,
    duration: entry.duration,
    error: entry.error,
  }));
}

function namesSet(results: TestResult[]): Set<string> {
  return new Set(results.map(result => result.testName));
}

export function evaluateTestOutcomes(
  baseline: TestResult[],
  patched: TestResult[],
  failToPassTests: string[],
): ParsedEvaluation {
  const patchedByName = new Map<string, TestResult>();
  for (const result of patched) {
    patchedByName.set(result.testName, result);
  }

  const failToPassResults: TestResult[] = failToPassTests.map(name => {
    const matched = patchedByName.get(name);
    return matched ?? { testName: name, passed: false, error: 'Missing from patched test output' };
  });

  const baselinePassed = baseline.filter(result => result.passed);
  const baselinePassedNames = namesSet(baselinePassed);
  const passToPassResults: TestResult[] = [];

  for (const name of baselinePassedNames) {
    const patchedResult = patchedByName.get(name);
    if (!patchedResult) {
      passToPassResults.push({
        testName: name,
        passed: false,
        error: 'Missing from patched test output',
      });
      continue;
    }
    passToPassResults.push(patchedResult);
  }

  const regressionCount = passToPassResults.filter(result => !result.passed).length;
  const failToPassOk = failToPassResults.length > 0 && failToPassResults.every(result => result.passed);

  let status: TaskResultStatus = 'failed';
  if (failToPassOk && regressionCount === 0) {
    status = 'resolved';
  } else if (failToPassOk && regressionCount > 0) {
    status = 'regression';
  } else if (!failToPassOk) {
    status = 'failed';
  }

  return {
    failToPassResults,
    passToPassResults,
    regressionCount,
    resolved: status === 'resolved',
    status,
  };
}
