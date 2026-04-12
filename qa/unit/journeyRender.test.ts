import { describe, expect, it } from "vitest";

import { renderJourneyMap } from "../../src/map/renderJourneyMap.js";

describe("journey map renderer", () => {
  it("renders QA-readable journeys, blockers, and unmapped pages", () => {
    const rendered = renderJourneyMap({
      baseUrl: "http://example.test",
      visitedAt: "2026-04-12T10:00:00.000Z",
      authProfiles: ["public", "customer"],
      pages: [
        {
          path: "/",
          title: "Home",
          authProfile: "public",
          headings: ["Home"],
          notableElements: ["Nav: Pricing"],
          forms: [],
          authActive: false,
          errors: [],
        },
      ],
      transitions: [
        {
          id: "blocked",
          authProfile: "public",
          fromPath: "/pricing",
          triggerType: "blocked",
          triggerText: "Talk to sales",
          confidence: "low",
          observation: "observed",
          notes: ["Requires manual QA completion."],
          blocked: true,
        },
      ],
      journeys: [
        {
          id: "public:/pricing",
          title: "Home to Pricing",
          goal: "Reach pricing.",
          authProfile: "public",
          priority: "high",
          steps: [
            {
              path: "/",
              title: "Home",
              checkpoints: ["Heading visible: Home"],
            },
            {
              path: "/pricing",
              title: "Pricing",
              triggerText: "Pricing",
              triggerType: "nav",
              checkpoints: ["Heading visible: Pricing"],
            },
          ],
          checkpoints: ["Heading visible: Home", "Heading visible: Pricing"],
          blockers: [],
        },
      ],
      unmappedPages: [
        {
          authProfile: "customer",
          path: "/orders",
          title: "Orders",
          reason: "Seen during crawl but not selected as a primary mapped journey.",
        },
      ],
    });

    expect(rendered).toContain("# Journey Map");
    expect(rendered).toContain("## Priority Journeys");
    expect(rendered).toContain("Talk to sales");
    expect(rendered).toContain("/orders");
  });
});
