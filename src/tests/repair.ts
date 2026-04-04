import path from "node:path";
import { spawn } from "node:child_process";
import fg from "fast-glob";

import { buildPrompt } from "../ai/buildPrompt.js";
import { invokeCliProvider } from "../ai/invokeCliProvider.js";
import type { CrawlGraph } from "../crawl/discoverSiteGraph.js";
import { renderAllOutputs } from "../render/renderAll.js";
import { sha256 } from "../shared/hash.js";
import { readJsonFile, writeJsonFile, writeTextFile } from "../shared/fs.js";
import type { AppPaths } from "../shared/paths.js";
import { normalizeTestSpecAuth, testSpecListSchema, testSpecSchema, type TestSpec } from "./schema.js";
import { listStoredTests, loadTestSpecById, writeTestSpecs } from "./store.js";

interface PlaywrightJsonReport {
  errors?: Array<{
    message?: string;
    stack?: string;
  }>;
  stats?: {
    expected?: number;
    unexpected?: number;
    flaky?: number;
    skipped?: number;
  };
  suites?: Array<{
    specs?: Array<{
      title?: string;
      tests?: Array<{
        results?: Array<{
          status?: string;
          error?: { message?: string };
        }>;
      }>;
    }>;
  }>;
}

export interface RepairOptions {
  paths: AppPaths;
  baseUrl: string;
  aiCommand: string;
  promptPath: string;
  outputPath: string;
  runDir: string;
  hints: string[];
  testFilter?: string;
  crawlGraph: CrawlGraph;
}

export interface PlaywrightRunSummary {
  failed: number;
  passed: number;
  reportPath: string;
  total: number;
}

export async function repairFailedTests(options: RepairOptions): Promise<TestSpec[]> {
  await runPlaywrightTests(options.paths.siteTestSpecDir, options.testFilter);
  const reportPath = getPlaywrightReportPath();
  const report = await readJsonFile<PlaywrightJsonReport>(reportPath);
  ensurePlaywrightRunSucceeded(report, options.paths.siteTestSpecDir);
  const storedTests = await listStoredTests(options.paths);
  const failures = collectFailures(report, storedTests, options.testFilter);

  const repaired: TestSpec[] = [];

  for (const failure of failures) {
    const prompt = await buildPrompt({
      mode: "repair",
      baseUrl: options.baseUrl,
      crawlGraph: options.crawlGraph,
      existingTests: storedTests,
      hints: options.hints,
      failingTest: failure.spec,
      failureSummary: failure.message,
    });
    await writeTextFile(options.promptPath, prompt);
    const rawOutput = await invokeCliProvider(options.aiCommand, prompt, {
      promptPath: options.promptPath,
      outputPath: options.outputPath,
    }, {
      onProgress: () => {},
    });
    const candidate = Array.isArray(rawOutput) ? rawOutput[0] : rawOutput;
    const parsed = testSpecSchema.parse(candidate);
    const updated: TestSpec = normalizeTestSpecAuth({
      ...failure.spec,
      ...parsed,
      id: failure.spec.id,
      metadata: {
        ...parsed.metadata,
        promptHash: sha256(prompt),
        generationTimestamp: new Date().toISOString(),
        repairHistory: [
          ...failure.spec.metadata.repairHistory,
          {
            repairedAt: new Date().toISOString(),
            reason: failure.message,
            sourceRunId: failure.spec.metadata.sourceRunId,
          },
        ],
      },
    });
    repaired.push(updated);
  }

  if (repaired.length > 0) {
    await writeTestSpecs(options.paths, repaired);
    const merged = mergeUpdatedTests(storedTests, repaired);
    await renderAllOutputs(options.paths, merged);
  }

  await writeTextFile(
    path.join(options.runDir, "repair-summary.md"),
    repaired.length === 0
      ? "No failing tests detected.\n"
      : repaired.map((spec) => `- Repaired ${spec.id}: ${spec.name}`).join("\n") + "\n",
  );

  return repaired;
}

export async function runGeneratedTests(
  paths: AppPaths,
  testFilter?: string,
): Promise<PlaywrightRunSummary> {
  await runPlaywrightTests(paths.siteTestSpecDir, testFilter);
  const reportPath = getPlaywrightReportPath();
  const report = await readJsonFile<PlaywrightJsonReport>(reportPath);
  ensurePlaywrightRunSucceeded(report, paths.siteTestSpecDir);
  return summarizePlaywrightReport(report, reportPath);
}

function mergeUpdatedTests(existing: TestSpec[], repaired: TestSpec[]): TestSpec[] {
  const repairedById = new Map(repaired.map((spec) => [spec.id, spec]));
  return existing.map((spec) => repairedById.get(spec.id) ?? spec);
}

function collectFailures(
  report: PlaywrightJsonReport,
  storedTests: TestSpec[],
  testFilter?: string,
): Array<{ spec: TestSpec; message: string }> {
  const failures: Array<{ spec: TestSpec; message: string }> = [];

  for (const suite of report.suites ?? []) {
    for (const specResult of suite.specs ?? []) {
      const matching = storedTests.find((stored) => stored.name === specResult.title || stored.id === testFilter);
      if (!matching) {
        continue;
      }
      const failedResult = specResult.tests?.flatMap((test) => test.results ?? []).find((result) => result.status === "failed");
      if (failedResult) {
        failures.push({
          spec: matching,
          message: failedResult.error?.message ?? "Unknown test failure",
        });
      }
    }
  }

  return failures;
}

function runPlaywrightTests(testDir: string, testFilter?: string): Promise<void> {
  return new Promise(async (resolve, reject) => {
    const testFiles = await fg("*.spec.ts", { cwd: testDir, absolute: true });
    if (testFiles.length === 0) {
      reject(new Error(`No generated site tests found in ${testDir}. Run generate or render first.`));
      return;
    }

    const args = ["playwright", "test", ...testFiles];
    if (testFilter) {
      args.push("--grep", testFilter);
    }

    const child = spawn("npx", args, {
      stdio: "inherit",
      shell: false,
    });

    child.on("exit", (code) => {
      if (code === 0 || code === 1) {
        resolve();
        return;
      }
      reject(new Error(`Playwright run exited with ${code ?? "unknown"}`));
    });
    child.on("error", reject);
  });
}

function getPlaywrightReportPath(): string {
  return path.join(process.cwd(), "artifacts/playwright-report.json");
}

function summarizePlaywrightReport(
  report: PlaywrightJsonReport,
  reportPath: string,
): PlaywrightRunSummary {
  let total = 0;
  let failed = 0;
  let passed = 0;

  for (const suite of report.suites ?? []) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const finalResult = [...(test.results ?? [])].reverse().find((result) => result.status);
        if (!finalResult?.status) {
          continue;
        }
        total += 1;
        if (finalResult.status === "failed") {
          failed += 1;
        } else if (finalResult.status === "passed") {
          passed += 1;
        }
      }
    }
  }

  if (total === 0 && report.stats) {
    passed = report.stats.expected ?? 0;
    failed = report.stats.unexpected ?? 0;
    total = passed + failed + (report.stats.flaky ?? 0) + (report.stats.skipped ?? 0);
  }

  return {
    total,
    passed,
    failed,
    reportPath,
  };
}

function ensurePlaywrightRunSucceeded(report: PlaywrightJsonReport, testDir: string): void {
  const errors = report.errors ?? [];
  if (errors.length === 0) {
    return;
  }

  const message = errors
    .map((error) => error.message?.trim())
    .filter(Boolean)
    .join("\n\n");

  throw new Error(
    `Playwright could not execute generated site tests in ${testDir}.\n\n${message || "Unknown Playwright error."}`,
  );
}

export async function validateRawAiOutput(raw: unknown): Promise<TestSpec[]> {
  return testSpecListSchema.parse(raw);
}

export async function loadTargetTests(paths: AppPaths, testFilter?: string): Promise<TestSpec[]> {
  if (!testFilter) {
    return listStoredTests(paths);
  }
  const selected = await loadTestSpecById(paths, testFilter);
  return selected ? [selected] : [];
}
