import { confirm, input, select } from "@inquirer/prompts";

import type { CommonCliOptions } from "../config/types.js";

export type MenuAction =
  | "crawl"
  | "map"
  | "plan"
  | "generate"
  | "run"
  | "repair"
  | "render"
  | "clear"
  | "list"
  | "validate"
  | "exit";

export interface InteractiveHandlers {
  crawl(options: CommonCliOptions): Promise<void>;
  map(options: CommonCliOptions): Promise<void>;
  plan(options: CommonCliOptions): Promise<JourneyPlanResult>;
  generate(options: CommonCliOptions): Promise<void>;
  run(options: CommonCliOptions): Promise<void>;
  repair(options: CommonCliOptions): Promise<void>;
  render(options: CommonCliOptions): Promise<void>;
  clear(options: CommonCliOptions): Promise<void>;
  list(options: CommonCliOptions): Promise<void>;
  validate(options: CommonCliOptions): Promise<void>;
}

export interface JourneyPlanResult {
  options: CommonCliOptions;
  planText: string;
}

export async function runInteractiveMenu(handlers: InteractiveHandlers): Promise<void> {
  let shouldExit = false;

  while (!shouldExit) {
    const action = await select<MenuAction>({
      message: "Choose an action",
      choices: [
        {
          name: "Map site journeys",
          value: "map",
          description: "Explore the site and produce a deterministic QA journey map",
        },
        {
          name: "Plan site journeys",
          value: "plan",
          description: "Crawl the site and produce an e2e journey test plan",
        },
        {
          name: "Generate tests",
          value: "generate",
          description: "Create new tests or regenerate existing page coverage; includes crawl",
        },
        { name: "Run generated tests", value: "run", description: "Execute site tests with Playwright" },
        { name: "Repair failing tests", value: "repair", description: "Run repair flow for failing generated tests" },
        { name: "Render site tests", value: "render", description: "Re-render site test files from TestGen data" },
        {
          name: "Clear generated content",
          value: "clear",
          description: "Delete all generated content for the current site workspace",
        },
        { name: "List TestGen specs", value: "list", description: "Show stored TestGen test specs" },
        { name: "Validate TestGen specs", value: "validate", description: "Validate one or all stored specs" },
        { name: "Crawl site pages", value: "crawl", description: "Optional: inspect and save a crawl graph only" },
        { name: "Exit", value: "exit", description: "Leave the interactive menu" },
      ],
      pageSize: 10,
    });

    switch (action) {
      case "crawl":
        await handlers.crawl(await promptCrawlOptions());
        break;
      case "map":
        await handlers.map(await promptMapOptions());
        break;
      case "generate":
        await handlers.generate(await promptGenerateOptions());
        break;
      case "plan":
        await handlePlanAction(handlers, await promptPlanOptions());
        break;
      case "run":
        await handlers.run(await promptRunOptions());
        break;
      case "repair":
        await handlers.repair(await promptRepairOptions());
        break;
      case "render":
        await handlers.render({});
        break;
      case "clear": {
        const confirmed = await confirm({
          message: "Delete all generated content for the current site?",
          default: false,
        });
        if (confirmed) {
          await handlers.clear({});
        }
        break;
      }
      case "list":
        await handlers.list({});
        break;
      case "validate":
        await handlers.validate(await promptValidateOptions());
        break;
      case "exit":
        shouldExit = true;
        break;
    }

    if (!shouldExit) {
      const continueMenu = await confirm({
        message: "Back to the menu?",
        default: true,
      });
      shouldExit = !continueMenu;
    }
  }
}

export function parseListInput(inputValue: string): string[] {
  return inputValue
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

async function promptCrawlOptions(): Promise<CommonCliOptions> {
  const auth = await confirm({ message: "Use auth flow?", default: false });
  return {
    baseUrl: await askText("Base URL override (blank = use .env): "),
    auth,
    authProfile: auth ? parseListInput((await askText("Auth profiles, comma-separated (blank = all configured): ")) ?? "") : undefined,
    maxPages: await askNumber("Max pages (blank = default): "),
    siteConfig: await askText("Site config path (blank = none): "),
  };
}

async function promptGenerateOptions(): Promise<CommonCliOptions> {
  const generationMode = await select<"new" | "regenerate">({
    message: "How should generation behave?",
    choices: [
      {
        name: "Generate tests for pages without coverage",
        value: "new",
        description: "Only target uncovered pages",
      },
      {
        name: "Regenerate tests for pages with existing coverage",
        value: "regenerate",
        description: "Replace coverage for already-generated pages",
      },
    ],
  });

  const auth = await confirm({ message: "Use auth flow?", default: false });
  return {
    baseUrl: await askText("Base URL override (blank = use .env): "),
    auth,
    authProfile: auth ? parseListInput((await askText("Auth profiles, comma-separated (blank = all configured): ")) ?? "") : undefined,
    maxPages: await askNumber("Max pages (blank = default): "),
    maxTests: await askNumber("Max tests (blank = no limit): "),
    generationMode,
    hint: parseListInput((await askText("Hints, comma-separated (blank = none): ")) ?? ""),
    page: parseListInput(
      (await askText("Page selectors, comma-separated (blank = all matching): ")) ?? "",
    ),
    dryRun: await confirm({ message: "Dry run only?", default: false }),
    siteConfig: await askText("Site config path (blank = none): "),
  };
}

async function promptMapOptions(): Promise<CommonCliOptions> {
  const auth = await confirm({ message: "Use auth flow?", default: false });
  return {
    baseUrl: await askText("Base URL override (blank = use .env): "),
    auth,
    authProfile: auth ? parseListInput((await askText("Auth profiles, comma-separated (blank = all configured): ")) ?? "") : undefined,
    maxPages: await askNumber("Max pages (blank = default): "),
    siteConfig: await askText("Site config path (blank = none): "),
  };
}

async function promptPlanOptions(): Promise<CommonCliOptions> {
  const auth = await confirm({ message: "Use auth flow?", default: false });
  return {
    baseUrl: await askText("Base URL override (blank = use .env): "),
    auth,
    authProfile: auth ? parseListInput((await askText("Auth profiles, comma-separated (blank = all configured): ")) ?? "") : undefined,
    maxPages: await askNumber("Max pages (blank = default): "),
    hint: parseListInput((await askText("Planning hints, comma-separated (blank = none): ")) ?? ""),
    siteConfig: await askText("Site config path (blank = none): "),
  };
}

async function handlePlanAction(
  handlers: InteractiveHandlers,
  options: CommonCliOptions,
): Promise<void> {
  const result = await handlers.plan(options);
  const implement = await confirm({
    message: "Implement this journey plan into generated tests now?",
    default: false,
  });

  if (!implement) {
    return;
  }

  const generationMode = await select<"new" | "regenerate">({
    message: "How should implementation behave?",
    choices: [
      {
        name: "Generate tests for uncovered pages",
        value: "new",
        description: "Preserve existing coverage and add new tests where missing",
      },
      {
        name: "Regenerate tests for covered pages",
        value: "regenerate",
        description: "Replace coverage for pages already represented in TestGen data",
      },
    ],
  });

  const dryRun = await confirm({
    message: "Dry run implementation only?",
    default: false,
  });

  await handlers.generate({
    ...result.options,
    generationMode,
    dryRun,
    journeyPlanText: result.planText,
  });
}

async function promptRunOptions(): Promise<CommonCliOptions> {
  return {
    test: await askText("Run only one test by id or name (blank = all): "),
  };
}

async function promptRepairOptions(): Promise<CommonCliOptions> {
  const auth = await confirm({ message: "Use auth flow?", default: false });
  return {
    baseUrl: await askText("Base URL override (blank = use .env): "),
    auth,
    authProfile: auth ? parseListInput((await askText("Auth profiles, comma-separated (blank = all configured): ")) ?? "") : undefined,
    maxPages: await askNumber("Max pages (blank = default): "),
    hint: parseListInput((await askText("Hints, comma-separated (blank = none): ")) ?? ""),
    test: await askText("Repair only one test by id or name (blank = all failures): "),
    siteConfig: await askText("Site config path (blank = none): "),
  };
}

async function promptValidateOptions(): Promise<CommonCliOptions> {
  return {
    test: await askText("Validate only one test by id or name (blank = all): "),
  };
}

async function askText(message: string): Promise<string | undefined> {
  const value = (await input({ message })).trim();
  return value || undefined;
}

async function askNumber(message: string): Promise<number | undefined> {
  const value = await askText(message);
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}
