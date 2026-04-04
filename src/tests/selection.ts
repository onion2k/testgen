import type { CrawlGraph } from "../crawl/discoverSiteGraph.js";
import { getEffectiveAuthProfile, type TestSpec } from "./schema.js";

export interface GenerationTargetSelection {
  mode: "new" | "regenerate";
  selectedPages: CrawlGraph["pages"];
  selectedPaths: string[];
  selectedKeys: string[];
  matchedSelectors: string[];
  unmatchedSelectors: string[];
}

export function selectGenerationTargets(
  crawlGraph: CrawlGraph,
  existingTests: TestSpec[],
  mode: "new" | "regenerate",
  selectors: string[] = [],
): GenerationTargetSelection {
  const coveredPaths = collectCoveredPaths(existingTests);
  const modeSelectedPages = crawlGraph.pages.filter((page) =>
    mode === "new"
      ? !coveredPaths.has(pageCoverageKey(page.path, page.authProfile))
      : coveredPaths.has(pageCoverageKey(page.path, page.authProfile)),
  );

  if (selectors.length === 0) {
    return {
      mode,
      selectedPages: modeSelectedPages,
      selectedPaths: modeSelectedPages.map((page) => page.path),
      selectedKeys: modeSelectedPages.map((page) => pageCoverageKey(page.path, page.authProfile)),
      matchedSelectors: [],
      unmatchedSelectors: [],
    };
  }

  const normalizedSelectors = selectors.map((selector) => selector.trim()).filter(Boolean);
  const matchedSelectors: string[] = [];
  const unmatchedSelectors: string[] = [];
  const selectedPages = modeSelectedPages.filter((page) => {
    const matches = normalizedSelectors.filter((selector) => matchesPageSelector(page, selector));
    for (const selector of matches) {
      if (!matchedSelectors.includes(selector)) matchedSelectors.push(selector);
    }
    return matches.length > 0;
  });

  for (const selector of normalizedSelectors) {
    if (!matchedSelectors.includes(selector)) {
      unmatchedSelectors.push(selector);
    }
  }

  return {
    mode,
    selectedPages,
    selectedPaths: selectedPages.map((page) => page.path),
    selectedKeys: selectedPages.map((page) => pageCoverageKey(page.path, page.authProfile)),
    matchedSelectors,
    unmatchedSelectors,
  };
}

export function selectTestsForPaths(specs: TestSpec[], paths: string[]): TestSpec[] {
  const pathSet = new Set(paths);
  return specs.filter((spec) => {
    const relatedPaths = collectSpecPagePaths(spec);
    return relatedPaths.some((relatedPath) => pathSet.has(relatedPath));
  });
}

export function mergeGeneratedTests(
  existingTests: TestSpec[],
  updatedTests: TestSpec[],
  mode: "new" | "regenerate",
  selectedKeys: string[],
): TestSpec[] {
  if (mode === "new") {
    return mergeById(existingTests, updatedTests);
  }

  const selectedPathSet = new Set(selectedKeys);
  const untouched = existingTests.filter((spec) => {
    const relatedPaths = collectSpecCoverageKeys(spec);
    return !relatedPaths.some((relatedPath) => selectedPathSet.has(relatedPath));
  });

  return [...untouched, ...updatedTests].sort((left, right) => left.name.localeCompare(right.name));
}

function mergeById(existing: TestSpec[], updated: TestSpec[]): TestSpec[] {
  const updatedById = new Map(updated.map((spec) => [spec.id, spec]));
  const merged = existing.map((spec) => updatedById.get(spec.id) ?? spec);

  for (const spec of updated) {
    if (!existing.some((existingSpec) => existingSpec.id === spec.id)) {
      merged.push(spec);
    }
  }

  return merged.sort((left, right) => left.name.localeCompare(right.name));
}

function collectCoveredPaths(specs: TestSpec[]): Set<string> {
  return new Set(specs.flatMap((spec) => collectSpecCoverageKeys(spec)));
}

function collectSpecPagePaths(spec: TestSpec): string[] {
  const paths = new Set<string>([spec.startPath]);
  for (const action of spec.actions) {
    if ("target" in action && action.target.pagePath) {
      paths.add(action.target.pagePath);
    }
  }
  for (const assertion of spec.assertions) {
    if ("target" in assertion && assertion.target.pagePath) {
      paths.add(assertion.target.pagePath);
    }
  }
  return [...paths];
}

function collectSpecCoverageKeys(spec: TestSpec): string[] {
  const authProfile = getEffectiveAuthProfile(spec);
  const paths = new Set<string>([pageCoverageKey(spec.startPath, authProfile)]);
  for (const action of spec.actions) {
    if ("target" in action && action.target.pagePath) {
      paths.add(pageCoverageKey(action.target.pagePath, authProfile));
    }
  }
  for (const assertion of spec.assertions) {
    if ("target" in assertion && assertion.target.pagePath) {
      paths.add(pageCoverageKey(assertion.target.pagePath, authProfile));
    }
  }
  return [...paths];
}

function pageCoverageKey(path: string, authProfile: string): string {
  return `${authProfile}:${path}`;
}

function matchesPageSelector(page: CrawlGraph["pages"][number], selector: string): boolean {
  const lowerSelector = selector.toLowerCase();
  return (
    page.path === selector ||
    page.title.toLowerCase() === lowerSelector ||
    page.canonicalUrl === selector ||
    page.canonicalUrl?.toLowerCase() === lowerSelector
  );
}
