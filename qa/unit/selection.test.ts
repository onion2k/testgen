import { describe, expect, it } from "vitest";

import type { CrawlGraph } from "../../src/crawl/discoverSiteGraph.js";
import { mergeGeneratedTests, selectGenerationTargets } from "../../src/tests/selection.js";
import { createSampleSpec } from "../fixtures/sampleSpec.js";

function createGraph(): CrawlGraph {
  return {
    baseUrl: "http://example.test",
    authProfiles: ["public", "customer"],
    visitedAt: new Date().toISOString(),
    pages: [
      {
        path: "/",
        title: "Home",
        authProfile: "public",
        links: ["/pricing", "/about"],
        headings: ["Home"],
        buttons: [],
        navItems: [],
        forms: [],
        errors: [],
        authActive: false,
      },
      {
        path: "/pricing",
        title: "Pricing",
        authProfile: "public",
        links: ["/"],
        headings: ["Pricing"],
        buttons: [],
        navItems: [],
        forms: [],
        errors: [],
        authActive: false,
      },
      {
        path: "/about",
        title: "About",
        authProfile: "public",
        links: ["/"],
        headings: ["About"],
        buttons: [],
        navItems: [],
        forms: [],
        errors: [],
        authActive: false,
      },
    ],
  };
}

describe("selection", () => {
  it("selects uncovered pages for new generation", () => {
    const selection = selectGenerationTargets(createGraph(), [createSampleSpec()], "new");
    expect(selection.selectedPaths).toEqual(["/about"]);
  });

  it("selects covered pages for regenerate mode and filters by page selector", () => {
    const selection = selectGenerationTargets(createGraph(), [createSampleSpec()], "regenerate", ["/pricing"]);
    expect(selection.selectedPaths).toEqual(["/pricing"]);
  });

  it("replaces only targeted page tests during regenerate mode", () => {
    const existing = [createSampleSpec()];
    const updated = [
      {
        ...createSampleSpec(),
        id: "pricing-refresh",
        name: "Pricing refresh",
      },
    ];
    const merged = mergeGeneratedTests(existing, updated, "regenerate", ["public:/pricing"]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.id).toBe("pricing-refresh");
  });
});
