import { chromium } from "@playwright/test";

import type { CrawlGraph, CrawlPageData } from "../crawl/discoverSiteGraph.js";
import { getAuthStatePath, type AppPaths } from "../shared/paths.js";
import { isSameOrigin, normalizePath, toAbsoluteUrl } from "../shared/url.js";
import type { Journey, JourneyMap, JourneyPage, JourneyStep, JourneyTransition } from "./types.js";
import { buildPageCheckpoints, classifyAnchor, classifyForm } from "./heuristics.js";

export interface ExploreJourneyMapOptions {
  baseUrl: string;
  crawlGraph: CrawlGraph;
  paths: AppPaths;
}

interface DomAnchor {
  text: string;
  href: string;
  inNav: boolean;
  looksLikeCta: boolean;
}

interface DomButton {
  text: string;
  inForm: boolean;
}

interface ExplorationResult {
  transitions: JourneyTransition[];
  pageNotes: string[];
}

export async function exploreJourneyMap(options: ExploreJourneyMapOptions): Promise<JourneyMap> {
  const pageMap = options.crawlGraph.pages.map((page) => toJourneyPage(page));
  const transitions: JourneyTransition[] = [];

  const pagesByProfile = groupPagesByProfile(options.crawlGraph.pages);
  for (const [authProfile, pages] of pagesByProfile.entries()) {
    const browser = await chromium.launch();
    const storageStatePath = authProfile === "public" ? undefined : getAuthStatePath(options.paths, authProfile);
    const context = await browser.newContext(storageStatePath ? { storageState: storageStatePath } : undefined);
    const page = await context.newPage();

    try {
      for (const crawlPage of pages) {
        const explored = await explorePage(crawlPage, options.baseUrl, page);
        transitions.push(...explored.transitions);

        const targetPage = pageMap.find(
          (candidate) => candidate.authProfile === crawlPage.authProfile && candidate.path === crawlPage.path,
        );
        if (targetPage) {
          targetPage.notableElements = uniqueStrings([...targetPage.notableElements, ...explored.pageNotes]);
        }
      }
    } finally {
      await browser.close();
    }
  }

  const authTransitions = inferAuthTransitions(options.crawlGraph.pages);
  transitions.push(...authTransitions);

  const dedupedTransitions = dedupeTransitions(transitions);
  const journeys = deriveJourneys(options.crawlGraph.pages, dedupedTransitions);
  const unmappedPages = deriveUnmappedPages(options.crawlGraph.pages, journeys);

  return {
    baseUrl: options.baseUrl,
    visitedAt: new Date().toISOString(),
    authProfiles: options.crawlGraph.authProfiles,
    pages: pageMap,
    transitions: dedupedTransitions,
    journeys,
    unmappedPages,
  };
}

async function explorePage(crawlPage: CrawlPageData, baseUrl: string, page: import("@playwright/test").Page): Promise<ExplorationResult> {
  const transitions: JourneyTransition[] = [];
  const pageNotes: string[] = [];
  const targetUrl = toAbsoluteUrl(crawlPage.path, baseUrl);

  try {
    await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
  } catch (error) {
    return {
      transitions: [
        {
          id: `${crawlPage.authProfile}:${crawlPage.path}:load-error`,
          authProfile: crawlPage.authProfile,
          fromPath: crawlPage.path,
          triggerType: "blocked",
          triggerText: "Open page",
          confidence: "low",
          observation: "observed",
          notes: [`Page load failed: ${error instanceof Error ? error.message : String(error)}`],
          blocked: true,
        },
      ],
      pageNotes: ["Page could not be re-opened during journey mapping."],
    };
  }

  const domData = await page.evaluate(() => {
    const readText = (element: Element): string =>
      (
        element.getAttribute("aria-label") ??
        element.getAttribute("title") ??
        element.textContent ??
        ""
      ).replace(/\s+/g, " ").trim();

    const anchors = Array.from(document.querySelectorAll("a[href]")).map((anchor) => {
      const element = anchor as HTMLAnchorElement;
      const text = readText(element);
      const className = element.className?.toString().toLowerCase() ?? "";
      return {
        text,
        href: element.href,
        inNav: Boolean(element.closest("nav, [role=navigation]")),
        looksLikeCta:
          className.includes("button") ||
          className.includes("cta") ||
          element.getAttribute("role") === "button" ||
          element.dataset.testid?.toLowerCase().includes("cta") === true,
      };
    });

    const buttons = Array.from(document.querySelectorAll("button, input[type=submit]")).map((button) => ({
      text: readText(button),
      inForm: Boolean(button.closest("form")),
    }));

    return { anchors, buttons };
  }) as { anchors: DomAnchor[]; buttons: DomButton[] };

  for (const anchor of domData.anchors) {
    if (!anchor.href || !isSameOrigin(anchor.href, baseUrl)) {
      continue;
    }

    const classified = classifyAnchor(anchor, baseUrl);
    transitions.push({
      id: `${crawlPage.authProfile}:${crawlPage.path}:${classified.triggerType}:${classified.toPath}:${classified.triggerText}`,
      authProfile: crawlPage.authProfile,
      fromPath: crawlPage.path,
      toPath: classified.toPath,
      triggerType: classified.triggerType,
      triggerText: classified.triggerText,
      confidence: classified.confidence,
      observation: "observed",
      notes: [],
      blocked: false,
    });
  }

  for (const form of crawlPage.forms) {
    const classified = classifyForm(form, baseUrl);
    const label = form.fields
      .map((field) => field.label ?? field.name ?? field.placeholder)
      .filter(Boolean)
      .join(", ");
    const triggerText = label ? `Submit form (${label})` : "Submit form";
    if (classified.kind === "safe-get" && classified.targetPath) {
      transitions.push({
        id: `${crawlPage.authProfile}:${crawlPage.path}:form:${classified.targetPath}:${triggerText}`,
        authProfile: crawlPage.authProfile,
        fromPath: crawlPage.path,
        toPath: classified.targetPath,
        triggerType: "form",
        triggerText,
        confidence: "medium",
        observation: "inferred",
        notes: classified.notes,
        blocked: false,
      });
      pageNotes.push(`Safe GET form can navigate to ${classified.targetPath}`);
      continue;
    }

    transitions.push({
      id: `${crawlPage.authProfile}:${crawlPage.path}:blocked-form:${triggerText}`,
      authProfile: crawlPage.authProfile,
      fromPath: crawlPage.path,
      triggerType: "blocked",
      triggerText,
      confidence: "medium",
      observation: "observed",
      notes: [...classified.notes, "Requires manual QA completion."],
      blocked: true,
    });
  }

  for (const button of domData.buttons) {
    if (button.inForm) {
      continue;
    }
    if (!button.text) {
      continue;
    }
    transitions.push({
      id: `${crawlPage.authProfile}:${crawlPage.path}:button:${button.text}`,
      authProfile: crawlPage.authProfile,
      fromPath: crawlPage.path,
      triggerType: "blocked",
      triggerText: button.text,
      confidence: "low",
      observation: "observed",
      notes: ["Standalone button present without a safe deterministic destination.", "Requires manual QA completion."],
      blocked: true,
    });
  }

  return {
    transitions,
    pageNotes,
  };
}

function toJourneyPage(page: CrawlPageData): JourneyPage {
  return {
    path: page.path,
    title: page.title,
    authProfile: page.authProfile,
    headings: page.headings,
    notableElements: uniqueStrings([
      ...page.navItems.slice(0, 3).map((item) => `Nav: ${item}`),
      ...page.buttons.slice(0, 3).map((button) => `Button: ${button}`),
    ]),
    forms: page.forms.map((form) => ({
      action: form.action,
      method: form.method,
      fieldLabels: form.fields
        .map((field) => field.label ?? field.name ?? field.placeholder)
        .filter((value): value is string => Boolean(value)),
    })),
    authActive: page.authActive,
    errors: page.errors,
  };
}

function groupPagesByProfile(pages: CrawlPageData[]): Map<string, CrawlPageData[]> {
  const grouped = new Map<string, CrawlPageData[]>();
  for (const page of pages) {
    const existing = grouped.get(page.authProfile) ?? [];
    existing.push(page);
    grouped.set(page.authProfile, existing.sort((left, right) => left.path.localeCompare(right.path)));
  }
  return grouped;
}

function inferAuthTransitions(pages: CrawlPageData[]): JourneyTransition[] {
  const publicPaths = new Set(pages.filter((page) => page.authProfile === "public").map((page) => page.path));
  return pages
    .filter((page) => page.authProfile !== "public")
    .filter((page) => !publicPaths.has(page.path))
    .map((page) => ({
      id: `${page.authProfile}:auth:${page.path}`,
      authProfile: page.authProfile,
      fromPath: "/",
      toPath: page.path,
      triggerType: "auth",
      triggerText: `Sign in as ${page.authProfile}`,
      confidence: "medium",
      observation: "inferred" as const,
      notes: ["Route only appeared when authenticated."],
      blocked: false,
    }));
}

function dedupeTransitions(transitions: JourneyTransition[]): JourneyTransition[] {
  const map = new Map<string, JourneyTransition>();
  for (const transition of transitions) {
    const key = [
      transition.authProfile,
      transition.fromPath,
      transition.toPath ?? "",
      transition.triggerType,
      transition.triggerText,
      transition.blocked ? "blocked" : "open",
    ].join("|");
    const existing = map.get(key);
    if (!existing || scoreConfidence(transition.confidence) > scoreConfidence(existing.confidence)) {
      map.set(key, transition);
    }
  }
  return [...map.values()].sort((left, right) =>
    left.authProfile === right.authProfile
      ? left.fromPath === right.fromPath
        ? left.triggerText.localeCompare(right.triggerText)
        : left.fromPath.localeCompare(right.fromPath)
      : left.authProfile.localeCompare(right.authProfile),
  );
}

export function deriveJourneys(pages: CrawlPageData[], transitions: JourneyTransition[]): Journey[] {
  const pageLookup = new Map(pages.map((page) => [`${page.authProfile}:${page.path}`, page] as const));
  const journeys: Journey[] = [];
  const addedTargets = new Set<string>();

  for (const transition of transitions.filter((candidate) => candidate.fromPath === "/" && candidate.toPath && !candidate.blocked)) {
    const targetPath = transition.toPath;
    if (!targetPath) {
      continue;
    }
    const page = pageLookup.get(`${transition.authProfile}:${targetPath}`);
    if (!page) {
      continue;
    }
    const key = `${transition.authProfile}:${targetPath}`;
    if (addedTargets.has(key)) {
      continue;
    }
    journeys.push(buildJourneyFromPath(pageLookup, transitions, transition.authProfile, targetPath, transition.triggerType === "cta" ? "high" : "medium"));
    addedTargets.add(key);
  }

  for (const transition of transitions.filter((candidate) => candidate.triggerType === "auth" && candidate.toPath && !candidate.blocked)) {
    const targetPath = transition.toPath;
    if (!targetPath) {
      continue;
    }
    const key = `${transition.authProfile}:${targetPath}`;
    if (addedTargets.has(key)) {
      continue;
    }
    journeys.push(buildJourneyFromPath(pageLookup, transitions, transition.authProfile, targetPath, "high"));
    addedTargets.add(key);
  }

  for (const page of pages) {
    if (page.path === "/") {
      continue;
    }
    const key = `${page.authProfile}:${page.path}`;
    if (addedTargets.has(key)) {
      continue;
    }
    const pathTransitions = findPath(transitions, page.authProfile, page.path);
    if (pathTransitions.length >= 2 && pathTransitions.length <= 3) {
      journeys.push(buildJourneyFromPath(pageLookup, transitions, page.authProfile, page.path, "medium"));
      addedTargets.add(key);
    }
  }

  for (const blocked of transitions.filter((candidate) => candidate.blocked)) {
    const sourcePage = pageLookup.get(`${blocked.authProfile}:${blocked.fromPath}`);
    if (!sourcePage) {
      continue;
    }
    journeys.push({
      id: `${blocked.authProfile}:${blocked.fromPath}:blocked:${blocked.triggerText}`,
      title: `${sourcePage.title}: manual follow-up for ${blocked.triggerText}`,
      goal: `Inspect the blocked flow starting from ${sourcePage.title}.`,
      authProfile: blocked.authProfile,
      priority: "medium",
      steps: [
        {
          path: sourcePage.path,
          title: sourcePage.title,
          triggerText: blocked.triggerText,
          triggerType: blocked.triggerType,
          checkpoints: buildPageCheckpoints(sourcePage),
        },
      ],
      checkpoints: buildPageCheckpoints(sourcePage),
      blockers: blocked.notes,
    });
  }

  return journeys.sort((left, right) =>
    left.priority === right.priority ? left.title.localeCompare(right.title) : priorityScore(right.priority) - priorityScore(left.priority),
  );
}

function buildJourneyFromPath(
  pageLookup: Map<string, CrawlPageData>,
  transitions: JourneyTransition[],
  authProfile: string,
  targetPath: string,
  priority: Journey["priority"],
): Journey {
  const pathTransitions = findPath(transitions, authProfile, targetPath);
  const steps: JourneyStep[] = [];
  const checkpoints: string[] = [];
  const blockers: string[] = [];

  const homePage = pageLookup.get(`${authProfile}:/`) ?? pageLookup.get("public:/");
  if (homePage) {
    const homeCheckpoints = buildPageCheckpoints(homePage);
    steps.push({
      path: homePage.path,
      title: homePage.title,
      checkpoints: homeCheckpoints,
    });
    checkpoints.push(...homeCheckpoints);
  }

  for (const transition of pathTransitions) {
    if (!transition.toPath) {
      continue;
    }
    const page = pageLookup.get(`${authProfile}:${transition.toPath}`);
    if (!page) {
      continue;
    }
    const pageCheckpoints = buildPageCheckpoints(page);
    steps.push({
      path: page.path,
      title: page.title,
      triggerText: transition.triggerText,
      triggerType: transition.triggerType,
      checkpoints: pageCheckpoints,
    });
    checkpoints.push(...pageCheckpoints);
    if (transition.blocked) {
      blockers.push(...transition.notes);
    }
  }

  const finalStep = steps[steps.length - 1];
  const targetPage = pageLookup.get(`${authProfile}:${targetPath}`);
  const title = finalStep ? `${steps[0]?.title ?? "Entry"} to ${finalStep.title}` : `Journey to ${targetPage?.title ?? targetPath}`;

  return {
    id: `${authProfile}:${targetPath}`,
    title,
    goal: `Reach ${targetPage?.title ?? targetPath} from the entry point and verify key checkpoints.`,
    authProfile,
    priority,
    steps,
    checkpoints: uniqueStrings(checkpoints),
    blockers: uniqueStrings(blockers),
  };
}

function findPath(transitions: JourneyTransition[], authProfile: string, targetPath: string): JourneyTransition[] {
  const queue: Array<{ path: string; steps: JourneyTransition[] }> = [{ path: "/", steps: [] }];
  const seen = new Set<string>(["/"]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      break;
    }
    if (current.path === targetPath) {
      return current.steps;
    }

    const outgoing = transitions.filter(
      (transition) =>
        transition.authProfile === authProfile &&
        transition.fromPath === current.path &&
        transition.toPath &&
        !transition.blocked,
    );
    for (const transition of outgoing) {
      if (!transition.toPath || seen.has(transition.toPath)) {
        continue;
      }
      seen.add(transition.toPath);
      queue.push({
        path: transition.toPath,
        steps: [...current.steps, transition],
      });
    }
  }

  return [];
}

function deriveUnmappedPages(pages: CrawlPageData[], journeys: Journey[]): JourneyMap["unmappedPages"] {
  const mapped = new Set(
    journeys.flatMap((journey) => journey.steps.map((step) => `${journey.authProfile}:${step.path}`)),
  );
  return pages
    .filter((page) => !mapped.has(`${page.authProfile}:${page.path}`))
    .map((page) => ({
      authProfile: page.authProfile,
      path: page.path,
      title: page.title,
      reason: "Seen during crawl but not selected as a primary mapped journey.",
    }));
}

function scoreConfidence(confidence: JourneyTransition["confidence"]): number {
  switch (confidence) {
    case "high":
      return 3;
    case "medium":
      return 2;
    default:
      return 1;
  }
}

function priorityScore(priority: Journey["priority"]): number {
  switch (priority) {
    case "high":
      return 3;
    case "medium":
      return 2;
    default:
      return 1;
  }
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
