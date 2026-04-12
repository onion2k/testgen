import { describe, expect, it } from "vitest";

import { deriveJourneys } from "../../src/map/exploreJourneyMap.js";

describe("journey selection", () => {
  it("prioritizes direct homepage and auth-gated journeys, then includes blocked follow-up flows", () => {
    const pages = [
      {
        path: "/",
        title: "Home",
        authProfile: "public",
        headings: ["Home"],
        buttons: [],
        navItems: ["Pricing"],
        links: ["/pricing"],
        forms: [],
        errors: [],
        authActive: false,
      },
      {
        path: "/pricing",
        title: "Pricing",
        authProfile: "public",
        headings: ["Pricing"],
        buttons: ["Talk to sales"],
        navItems: ["Home"],
        links: ["/"],
        forms: [],
        errors: [],
        authActive: false,
      },
      {
        path: "/",
        title: "Home",
        authProfile: "customer",
        headings: ["Home"],
        buttons: [],
        navItems: ["Orders"],
        links: ["/orders"],
        forms: [],
        errors: [],
        authActive: true,
      },
      {
        path: "/orders",
        title: "Orders",
        authProfile: "customer",
        headings: ["Orders"],
        buttons: ["View latest order"],
        navItems: ["Home"],
        links: ["/"],
        forms: [],
        errors: [],
        authActive: true,
      },
    ];

    const journeys = deriveJourneys(pages, [
      {
        id: "public-home-pricing",
        authProfile: "public",
        fromPath: "/",
        toPath: "/pricing",
        triggerType: "nav",
        triggerText: "Pricing",
        confidence: "high",
        observation: "observed",
        notes: [],
        blocked: false,
      },
      {
        id: "customer-auth-orders",
        authProfile: "customer",
        fromPath: "/",
        toPath: "/orders",
        triggerType: "auth",
        triggerText: "Sign in as customer",
        confidence: "medium",
        observation: "inferred",
        notes: ["Route only appeared when authenticated."],
        blocked: false,
      },
      {
        id: "public-pricing-sales",
        authProfile: "public",
        fromPath: "/pricing",
        triggerType: "blocked",
        triggerText: "Talk to sales",
        confidence: "low",
        observation: "observed",
        notes: ["Requires manual QA completion."],
        blocked: true,
      },
    ]);

    expect(journeys[0]?.title).toContain("Home to Orders");
    expect(journeys.some((journey) => journey.title.includes("Home to Pricing"))).toBe(true);
    expect(journeys.some((journey) => journey.blockers.includes("Requires manual QA completion."))).toBe(true);
  });
});
