import path from "node:path";
import { Command } from "commander";
import fs from "fs-extra";

import { buildPrompt } from "./ai/buildPrompt.js";
import { buildJourneyPlanPrompt } from "./ai/buildJourneyPlanPrompt.js";
import { invokeCliProvider, invokeCliTextProvider } from "./ai/invokeCliProvider.js";
import { authenticateProfilesIfNeeded } from "./crawl/authenticate.js";
import { discoverSiteGraph, type CrawlGraph } from "./crawl/discoverSiteGraph.js";
import { parseSitemapUrls } from "./crawl/sitemap.js";
import { loadEnv, loadSiteConfig, resolveSiteConfigPath } from "./config/loadEnv.js";
import type { CommonCliOptions, LoadedEnv } from "./config/types.js";
import { runInteractiveMenu, type JourneyPlanResult } from "./menu/interactive.js";
import { generateJourneyMapArtifacts } from "./map/generateJourneyMapArtifacts.js";
import { renderAllOutputs } from "./render/renderAll.js";
import { ensureDir, writeJsonFile, writeTextFile } from "./shared/fs.js";
import { createRunContext, resolveAppPaths, type AppPaths } from "./shared/paths.js";
import type { ArtifactRunContext } from "./config/types.js";
import { sha256 } from "./shared/hash.js";
import { getEffectiveAuthProfile, normalizeTestSpecAuth, testSpecListSchema, type TestSpec } from "./tests/schema.js";
import { repairFailedTests, runGeneratedTests } from "./tests/repair.js";
import { listStoredTests, loadTestSpecById, replaceAllTestSpecs } from "./tests/store.js";
import { mergeGeneratedTests, selectGenerationTargets, selectTestsForPaths } from "./tests/selection.js";
import { ZodError } from "zod";

const program = new Command();

program
  .name("ai-playwright-test-generator")
  .description("Discover, generate, render, validate, and repair Playwright tests from structured specs.");

program.action(async () => {
  await runMenu();
});

program
  .command("menu")
  .description("Open the interactive menu")
  .action(async () => {
    await runMenu();
  });

program
  .command("crawl")
  .option("--base-url <url>")
  .option("--auth")
  .option("--auth-profile <name...>")
  .option("--max-pages <count>")
  .option("--site-config <path>")
  .action(async (options: CommonCliOptions) => {
    await executeCrawl(options);
  });

program
  .command("map")
  .option("--base-url <url>")
  .option("--auth")
  .option("--auth-profile <name...>")
  .option("--max-pages <count>")
  .option("--site-config <path>")
  .description("Explore the site and output a deterministic QA journey map")
  .action(async (options: CommonCliOptions) => {
    await executeMap(options);
  });

program
  .command("plan")
  .option("--base-url <url>")
  .option("--auth")
  .option("--auth-profile <name...>")
  .option("--max-pages <count>")
  .option("--hint <text...>")
  .option("--site-config <path>")
  .description("Crawl the site and output an e2e journey test plan")
  .action(async (options: CommonCliOptions) => {
    await executePlan(options);
  });

program
  .command("generate")
  .option("--base-url <url>")
  .option("--auth")
  .option("--auth-profile <name...>")
  .option("--max-pages <count>")
  .option("--max-tests <count>")
  .option("--generation-mode <mode>", "new or regenerate", "new")
  .option("--hint <text...>")
  .option("--page <selector...>")
  .option("--dry-run")
  .option("--site-config <path>")
  .action(async (options: CommonCliOptions) => {
    await executeGenerate(options);
  });

program
  .command("run")
  .option("--test <idOrName>")
  .action(async (options: CommonCliOptions) => {
    await executeRun(options);
  });

program
  .command("repair")
  .option("--base-url <url>")
  .option("--auth")
  .option("--auth-profile <name...>")
  .option("--max-pages <count>")
  .option("--hint <text...>")
  .option("--test <idOrName>")
  .option("--site-config <path>")
  .action(async (options: CommonCliOptions) => {
    await executeRepair(options);
  });

program
  .command("render")
  .action(async () => {
    await executeRender({});
  });

program
  .command("clear")
  .description("Delete all generated content for the current site workspace")
  .action(async () => {
    await executeClear({});
  });

program
  .command("list")
  .action(async () => {
    await executeList({});
  });

program
  .command("validate")
  .option("--test <idOrName>")
  .action(async (options: CommonCliOptions) => {
    await executeValidate(options);
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function bootstrap(options: Pick<CommonCliOptions, "baseUrl">) {
  const env = loadEnv(process.cwd(), { baseUrl: options.baseUrl });
  const paths = resolveAppPaths(env);
  env.authStatePath = paths.authStatePath;
  const run = createRunContext(paths);
  await ensureDir(run.runDir);
  return { env, paths, run };
}

async function runMenu(): Promise<void> {
  await runInteractiveMenu({
    crawl: executeCrawl,
    map: executeMap,
    plan: executePlan,
    generate: executeGenerate,
    run: executeRun,
    repair: executeRepair,
    render: executeRender,
    clear: executeClear,
    list: executeList,
    validate: executeValidate,
  });
}

async function executeCrawl(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap(options);
  printWorkspaceSummary("crawl", context.env, context.paths, context.run);
  const crawlGraph = await runCrawl(context.env, context.paths, context.run, {
    ...options,
    siteConfig: options.siteConfig,
  });
  printResultSummary([
    `Crawled ${crawlGraph.pages.length} pages`,
    `Discovery JSON: ${path.join(context.run.runDir, "discovery.json")}`,
  ]);
}

async function executeMap(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap(options);
  printWorkspaceSummary("map", context.env, context.paths, context.run);
  printStage(1, "crawl");
  const crawlGraph = await runCrawl(context.env, context.paths, context.run, options);
  printStage(2, "explore journeys");
  const artifactResult = await generateJourneyMapArtifacts({
    baseUrl: context.env.baseUrl,
    crawlGraph,
    paths: context.paths,
    runDir: context.run.runDir,
  });

  printResultSummary([
    `Mapped ${artifactResult.journeyMap.journeys.length} journey candidate(s)`,
    `Journey map JSON: ${artifactResult.jsonPath}`,
    `Journey map Markdown: ${artifactResult.markdownPath}`,
  ]);
}

async function executePlan(options: CommonCliOptions): Promise<JourneyPlanResult> {
  const context = await bootstrap(options);
  printWorkspaceSummary("plan", context.env, context.paths, context.run);
  printStage(1, "crawl");
  const crawlGraph = await runCrawl(context.env, context.paths, context.run, options);
  printStage(2, "build journey plan prompt");
  const prompt = buildJourneyPlanPrompt({
    baseUrl: context.env.baseUrl,
    crawlGraph,
    hints: options.hint ?? [],
  });
  const promptArtifactPath = path.join(context.run.runDir, "journey-plan-prompt.txt");
  const planArtifactPath = path.join(context.run.runDir, "journey-test-plan.md");
  await writeTextFile(promptArtifactPath, prompt);
  printStep(`Built journey planning prompt${options.hint?.length ? ` with ${options.hint.length} hint(s)` : ""}`);

  printStage(3, "invoke AI");
  printStep("Invoking AI command");
  const plan = await invokeCliTextProvider(context.env.aiCommand, prompt, {
    promptPath: context.env.aiPromptPath,
    outputPath: context.env.aiOutputPath,
  }, {
    onProgress: (message) => printStep(message),
  });
  await writeTextFile(planArtifactPath, plan);

  printResultSummary([
    `Generated journey plan`,
    `Prompt: ${promptArtifactPath}`,
    `Plan: ${planArtifactPath}`,
  ]);
  console.log("");
  console.log(plan);
  return {
    options,
    planText: plan,
  };
}

async function executeGenerate(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap(options);
  printWorkspaceSummary("generate", context.env, context.paths, context.run);
  printStage(1, "crawl");
  const crawlGraph = await runCrawl(context.env, context.paths, context.run, options);
  const existingTests = await listStoredTests(context.paths);
  printStep(`Loaded ${existingTests.length} existing test specs`);
  const generationMode = parseGenerationMode(options.generationMode);
  const selection = selectGenerationTargets(crawlGraph, existingTests, generationMode, options.page ?? []);
  if (selection.unmatchedSelectors.length > 0) {
    throw new Error(`Unknown page selector(s): ${selection.unmatchedSelectors.join(", ")}`);
  }
  if (selection.selectedPages.length === 0) {
    throw new Error(
      generationMode === "new"
        ? "No uncovered pages matched the current selection."
        : "No previously generated pages matched the current selection.",
    );
  }
  const selectedExistingTests =
    generationMode === "regenerate" ? selectTestsForPaths(existingTests, selection.selectedPaths) : existingTests;
  printStep(
    generationMode === "new"
      ? `Selected ${selection.selectedPages.length} uncovered page(s) for generation`
      : `Selected ${selection.selectedPages.length} previously generated page(s) for regeneration`,
  );
  printStep(`Target pages: ${selection.selectedPaths.join(", ")}`);
  printStage(2, "build prompt");
  const prompt = await buildPrompt({
    mode: "generate",
    baseUrl: context.env.baseUrl,
    crawlGraph: {
      ...crawlGraph,
      pages: selection.selectedPages,
    },
    existingTests: selectedExistingTests,
    generationMode,
    hints: options.hint ?? [],
    journeyPlanText: options.journeyPlanText,
  });
  printStep(`Built AI prompt${options.hint?.length ? ` with ${options.hint.length} hint(s)` : ""}`);
  await writeTextFile(context.env.aiPromptPath, prompt);
  await writeTextFile(path.join(context.run.runDir, "ai-prompt.txt"), prompt);

  printStage(3, "invoke AI");
  printStep("Invoking AI command");
  const rawOutput = await invokeCliProvider(context.env.aiCommand, prompt, {
    promptPath: context.env.aiPromptPath,
    outputPath: context.env.aiOutputPath,
  }, {
    onProgress: (message) => printStep(message),
  });
  await writeJsonFile(path.join(context.run.runDir, "ai-output.json"), rawOutput);

  printStage(4, "validate AI output");
  const parsed = validateGeneratedTests(rawOutput, {
    aiOutputPath: path.join(context.run.runDir, "ai-output.json"),
    promptPath: path.join(context.run.runDir, "ai-prompt.txt"),
  });
  const normalized = normalizeGeneratedTests(parsed, context.run.runId, prompt, options.maxTests);
  await writeJsonFile(path.join(context.run.runDir, "validated-tests.json"), normalized);
  printStep(`Validated ${normalized.length} generated test spec(s)`);

  if (!options.dryRun) {
    printStage(5, "write and render");
    const finalSpecs = mergeGeneratedTests(existingTests, normalized, generationMode, selection.selectedKeys);
    await replaceAllTestSpecs(context.paths, finalSpecs);
    await renderAllOutputs(context.paths, finalSpecs);
    printStep(`Wrote ${normalized.length} spec file(s) and rendered generated output`);
  } else {
    printStage(5, "dry-run complete");
    printStep(`Validated ${normalized.length} spec(s) in dry-run mode`);
  }

  await writeTextFile(
    path.join(context.run.runDir, "summary.md"),
    `Generated ${normalized.length} test specs${options.dryRun ? " (dry run)" : ""}.\n`,
  );
  printResultSummary([
    `Generated ${normalized.length} test spec(s)${options.dryRun ? " [dry-run]" : ""}`,
    `Selection mode: ${generationMode}`,
    `TestGen data: ${context.paths.testgenDataDir}`,
    `TestGen test specs: ${context.paths.testgenSpecDir}`,
    `Site tests: ${context.paths.siteTestsDir}`,
    `Site test specs: ${context.paths.siteTestSpecDir}`,
    `Site test page objects: ${context.paths.siteTestPageObjectsDir}`,
    `Run artifacts: ${context.run.runDir}`,
  ]);
}

async function executeRun(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap({});
  printWorkspaceSummary("run", context.env, context.paths, context.run);
  printStage(1, "load generated tests");
  const storedTests = await listStoredTests(context.paths);
  printStep(`Found ${storedTests.length} stored test spec(s)`);
  printStage(2, "run Playwright");
  const summary = await runGeneratedTests(context.paths, options.test);
  printResultSummary([
    `Executed ${summary.total} Playwright test(s)`,
    `Passed: ${summary.passed}`,
    `Failed: ${summary.failed}`,
    `Site test specs: ${context.paths.siteTestSpecDir}`,
    `Playwright report: ${summary.reportPath}`,
  ]);
}

async function executeRepair(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap(options);
  printWorkspaceSummary("repair", context.env, context.paths, context.run);
  printStage(1, "crawl");
  const crawlGraph = await runCrawl(context.env, context.paths, context.run, options);
  printStage(2, "run generated tests");
  printStep("Running repair flow against generated tests");
  const repaired = await repairFailedTests({
    paths: context.paths,
    baseUrl: context.env.baseUrl,
    aiCommand: context.env.aiCommand,
    promptPath: context.env.aiPromptPath,
    outputPath: context.env.aiOutputPath,
    runDir: context.run.runDir,
    hints: options.hint ?? [],
    testFilter: options.test,
    crawlGraph,
  });
  printResultSummary([
    `Repaired ${repaired.length} test spec(s)`,
    `Repair summary: ${path.join(context.run.runDir, "repair-summary.md")}`,
    `Site test specs: ${context.paths.siteTestSpecDir}`,
    `Site test page objects: ${context.paths.siteTestPageObjectsDir}`,
  ]);
}

async function executeRender(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap(options);
  printWorkspaceSummary("render", context.env, context.paths, context.run);
  printStage(1, "load stored specs");
  const storedTests = await listStoredTests(context.paths);
  printStage(2, "render output");
  await renderAllOutputs(context.paths, storedTests);
  printResultSummary([
    `Rendered ${storedTests.length} stored test spec(s)`,
    `Site test specs: ${context.paths.siteTestSpecDir}`,
    `Site test page objects: ${context.paths.siteTestPageObjectsDir}`,
  ]);
}

async function executeClear(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap(options);
  printWorkspaceSummary("clear", context.env, context.paths, context.run);
  const exists = await fs.pathExists(context.paths.siteDir);
  if (!exists) {
    printResultSummary([`No generated content found for ${context.paths.siteDir}`]);
    return;
  }

  await fs.remove(context.paths.siteDir);
  printResultSummary([
    `Deleted generated content for current site`,
    `Removed workspace: ${context.paths.siteDir}`,
  ]);
}

async function executeList(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap(options);
  const storedTests = await listStoredTests(context.paths);
  printWorkspaceSummary("list", context.env, context.paths, context.run);
  if (storedTests.length === 0) {
    printResultSummary([`No TestGen test specs found in ${context.paths.testgenSpecDir}`]);
    return;
  }
  console.log("");
  console.log("TestGen test specs:");
  for (const spec of storedTests) {
    console.log(`- ${spec.id} [${getEffectiveAuthProfile(spec)}] ${spec.name}`);
  }
  console.log("");
  console.log(`Total: ${storedTests.length}`);
}

async function executeValidate(options: CommonCliOptions): Promise<void> {
  const context = await bootstrap(options);
  printWorkspaceSummary("validate", context.env, context.paths, context.run);
  if (options.test) {
    const spec = await loadTestSpecById(context.paths, options.test);
    if (!spec) {
      throw new Error(`Unknown test: ${options.test}`);
    }
    printResultSummary([
      `Validated 1 test spec`,
      `Spec: ${spec.id}`,
      `Path: ${path.join(context.paths.testgenSpecDir, `${spec.id}.test.json`)}`,
    ]);
    return;
  }
  const storedTests = await listStoredTests(context.paths);
  printResultSummary([
    `Validated ${storedTests.length} test spec(s)`,
    `Specs directory: ${context.paths.testgenSpecDir}`,
  ]);
}

async function runCrawl(
  env: LoadedEnv,
  paths: AppPaths,
  run: ArtifactRunContext,
  options: CommonCliOptions,
) {
  printStep("Loading site config and auth state");
  const resolvedSiteConfigPath = await resolveSiteConfigPath(process.cwd(), options.siteConfig);
  printStep(
    resolvedSiteConfigPath ? `Using site config: ${resolvedSiteConfigPath}` : "No site config found; using defaults",
  );
  const siteConfig = await loadSiteConfig(process.cwd(), options.siteConfig);
  const sitemapUrls = await loadSitemapUrls(env.baseUrl, siteConfig?.sitemapPaths);
  printStep(`Resolved ${sitemapUrls.length} sitemap URL(s)`);
  const authSessions = await authenticateProfilesIfNeeded(
    env,
    paths,
    siteConfig,
    Boolean(options.auth),
    options.authProfile ?? [],
    (message) => printStep(message),
  );
  if (authSessions.length > 0) {
    printStep(`Prepared auth state for profiles: ${authSessions.map((session) => session.profile).join(", ")}`);
  } else {
    printStep("Running without auth state");
  }
  printStep(`Crawling ${env.baseUrl} with max pages ${Number(options.maxPages ?? env.crawlMaxPages)}`);

  const crawlGraphs: CrawlGraph[] = [];
  crawlGraphs.push(
    await discoverSiteGraph({
      baseUrl: env.baseUrl,
      maxPages: Number(options.maxPages ?? env.crawlMaxPages),
      sitemapUrls,
      siteConfig,
      authProfile: "public",
    }),
  );

  for (const session of authSessions) {
    crawlGraphs.push(
      await discoverSiteGraph({
        baseUrl: env.baseUrl,
        maxPages: Number(options.maxPages ?? env.crawlMaxPages),
        storageStatePath: session.storageStatePath,
        sitemapUrls,
        siteConfig: mergeSiteConfigWithProfile(siteConfig, session.profile),
        authProfile: session.profile,
      }),
    );
  }

  const crawlGraph = combineCrawlGraphs(env.baseUrl, crawlGraphs);
  await writeJsonFile(path.join(run.runDir, "discovery.json"), crawlGraph);
  printStep(`Captured ${crawlGraph.pages.length} page(s) across profiles: ${crawlGraph.authProfiles.join(", ")}`);
  return crawlGraph;
}

function mergeSiteConfigWithProfile(
  siteConfig: Awaited<ReturnType<typeof loadSiteConfig>>,
  profile: string,
) {
  const profileConfig = siteConfig?.authProfiles?.[profile];
  if (!siteConfig || !profileConfig?.crawl) {
    return siteConfig;
  }

  return {
    ...siteConfig,
    crawl: {
      includePaths: [...new Set([...(siteConfig.crawl?.includePaths ?? []), ...(profileConfig.crawl.includePaths ?? [])])],
      excludePaths: [...new Set([...(siteConfig.crawl?.excludePaths ?? []), ...(profileConfig.crawl.excludePaths ?? [])])],
    },
  };
}

function combineCrawlGraphs(baseUrl: string, graphs: CrawlGraph[]): CrawlGraph {
  const authProfiles = [...new Set(graphs.flatMap((graph) => graph.authProfiles))];
  const pageMap = new Map<string, CrawlGraph["pages"][number]>();

  for (const graph of graphs) {
    for (const page of graph.pages) {
      pageMap.set(`${page.authProfile}:${page.path}`, page);
    }
  }

  const pages = [...pageMap.values()].sort((left, right) =>
    left.path === right.path ? left.authProfile.localeCompare(right.authProfile) : left.path.localeCompare(right.path),
  );

  return {
    baseUrl,
    authProfiles,
    pages,
    visitedAt: new Date().toISOString(),
  };
}

async function loadSitemapUrls(baseUrl: string, sitemapPaths: string[] = ["/sitemap.xml"]): Promise<string[]> {
  const urls: string[] = [];

  for (const sitemapPath of sitemapPaths) {
    const targetUrl = new URL(sitemapPath, baseUrl).toString();
    try {
      const response = await fetch(targetUrl);
      if (!response.ok) {
        continue;
      }
      const xml = await response.text();
      urls.push(...parseSitemapUrls(xml));
    } catch {
      continue;
    }
  }

  return urls;
}

function normalizeGeneratedTests(specs: TestSpec[], runId: string, prompt: string, maxTests?: number): TestSpec[] {
  const limited = typeof maxTests === "number" ? specs.slice(0, maxTests) : specs;
  return limited.map((spec) =>
    normalizeTestSpecAuth({
      ...spec,
      metadata: {
        ...spec.metadata,
        sourceRunId: runId,
        generationTimestamp: new Date().toISOString(),
        promptHash: sha256(prompt),
        repairHistory: spec.metadata.repairHistory ?? [],
      },
    }),
  );
}

function validateGeneratedTests(
  rawOutput: unknown,
  options: {
    aiOutputPath: string;
    promptPath: string;
  },
): TestSpec[] {
  try {
    return testSpecListSchema.parse(rawOutput);
  } catch (error) {
    if (!(error instanceof ZodError)) {
      throw error;
    }

    const formattedIssues = error.issues
      .slice(0, 8)
      .map((issue) => `- ${issue.path.join(".") || "<root>"}: ${issue.message}`)
      .join("\n");

    throw new Error(
      `AI output did not match the required test-spec schema.\n` +
        `Common issue: the model returned crawl/page objects instead of test specs.\n\n` +
        `Validation issues:\n${formattedIssues}\n\n` +
        `Saved artifacts:\n` +
        `- Prompt: ${options.promptPath}\n` +
        `- Raw AI output: ${options.aiOutputPath}`,
    );
  }
}

function printWorkspaceSummary(
  command: string,
  env: LoadedEnv,
  paths: AppPaths,
  run: ArtifactRunContext,
): void {
  console.log("");
  console.log(`${command.toUpperCase()}`);
  console.log(`Base URL: ${env.baseUrl}`);
  console.log(`Site workspace: ${paths.siteDir}`);
  console.log(`Run artifacts: ${run.runDir}`);
}

function printStep(message: string): void {
  console.log(`- ${message}`);
}

function printStage(index: number, label: string): void {
  console.log("");
  console.log(`Stage ${index}: ${label}`);
}

function printResultSummary(lines: string[]): void {
  console.log("");
  console.log("Result:");
  for (const line of lines) {
    console.log(`- ${line}`);
  }
}

function parseGenerationMode(value: string | undefined): "new" | "regenerate" {
  if (value === "new" || value === "regenerate" || value === undefined) {
    return value ?? "new";
  }
  throw new Error(`Invalid generation mode: ${value}. Use "new" or "regenerate".`);
}
