import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  BENCHMARK_REPORTS_DIR,
  BENCHMARK_RESULTS_FILE,
  type BenchmarkRun,
  type ROIReport,
  BenchmarkRunSchema,
  ROIReportSchema,
} from '../../models/benchmark.js';

function toAbsolute(basePath: string, relativePath: string): string {
  return join(basePath, relativePath);
}

export class ResultStorage {
  constructor(private readonly basePath: string) {}

  getResultsPath(): string {
    return toAbsolute(this.basePath, BENCHMARK_RESULTS_FILE);
  }

  getReportsDir(): string {
    return toAbsolute(this.basePath, BENCHMARK_REPORTS_DIR);
  }

  private async ensureResultsFile(): Promise<void> {
    const resultsPath = this.getResultsPath();
    await mkdir(dirname(resultsPath), { recursive: true });
    try {
      await readFile(resultsPath, 'utf8');
    } catch {
      await writeFile(resultsPath, '', 'utf8');
    }
  }

  async appendRun(run: BenchmarkRun): Promise<void> {
    const parsed = BenchmarkRunSchema.parse(run);
    await this.ensureResultsFile();
    await appendFile(this.getResultsPath(), JSON.stringify(parsed) + '\n', 'utf8');
  }

  async listRuns(): Promise<BenchmarkRun[]> {
    await this.ensureResultsFile();
    const content = await readFile(this.getResultsPath(), 'utf8');
    const lines = content
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean);

    const runs: BenchmarkRun[] = [];
    for (const line of lines) {
      const parsed = JSON.parse(line);
      runs.push(BenchmarkRunSchema.parse(parsed));
    }

    return runs;
  }

  async getLatestRun(): Promise<BenchmarkRun | null> {
    const runs = await this.listRuns();
    if (runs.length === 0) {
      return null;
    }

    runs.sort((left, right) => left.timestamp.localeCompare(right.timestamp));
    return runs[runs.length - 1];
  }

  async getRunById(runId: string): Promise<BenchmarkRun | null> {
    const runs = await this.listRuns();
    return runs.find(run => run.runId === runId) ?? null;
  }

  async writeROIReport(report: ROIReport, markdown: string): Promise<{ jsonPath: string; markdownPath: string }> {
    const parsed = ROIReportSchema.parse(report);
    const reportsDir = this.getReportsDir();
    await mkdir(reportsDir, { recursive: true });

    const jsonPath = join(reportsDir, `roi-${parsed.runId}.json`);
    const markdownPath = join(reportsDir, `roi-${parsed.runId}.md`);

    await writeFile(jsonPath, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
    await writeFile(markdownPath, markdown, 'utf8');

    return { jsonPath, markdownPath };
  }
}
