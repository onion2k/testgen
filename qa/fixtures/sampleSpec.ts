import type { TestSpec } from "../../src/tests/schema.js";

export function createSampleSpec(): TestSpec {
  return {
    id: "home-nav",
    name: "Home navigation reaches pricing",
    description: "Open the home page and navigate to pricing.",
    startPath: "/",
    requiresAuth: false,
    authProfile: "public",
    priority: "medium",
    tags: ["marketing"],
    actions: [
      {
        id: "goto-home",
        type: "goto",
        path: "/",
      },
      {
        id: "click-pricing",
        type: "click",
        target: {
          pageId: "home",
          pageName: "Home",
          pagePath: "/",
          locatorId: "pricing-link",
          locatorName: "Pricing",
          locatorType: "role",
          locatorValue: "link",
        },
      },
    ],
    assertions: [
      {
        id: "assert-pricing-url",
        type: "assertUrl",
        value: "/pricing",
      },
      {
        id: "assert-heading",
        type: "assertVisible",
        target: {
          pageId: "pricing",
          pageName: "Pricing",
          pagePath: "/pricing",
          locatorId: "pricing-heading",
          locatorName: "Pricing",
          locatorType: "role",
          locatorValue: "heading",
        },
      },
    ],
    metadata: {
      promptHash: "hash",
      generationTimestamp: "2026-04-02T00:00:00.000Z",
      sourceRunId: "run-1",
      repairHistory: [],
    },
  };
}
