import { describe, expect, it } from "vitest";

import { buildPageCheckpoints, classifyAnchor, classifyForm } from "../../src/map/heuristics.js";

describe("journey heuristics", () => {
  it("classifies navigation links ahead of generic links", () => {
    const classified = classifyAnchor(
      {
        text: "Pricing",
        href: "http://example.test/pricing",
        inNav: true,
        looksLikeCta: false,
      },
      "http://example.test",
    );

    expect(classified.triggerType).toBe("nav");
    expect(classified.confidence).toBe("high");
    expect(classified.toPath).toBe("/pricing");
  });

  it("marks GET forms as safe and POST forms as risky", () => {
    expect(
      classifyForm(
        {
          action: "/search",
          method: "get",
          fields: [{ label: "Search", name: "q", type: "search", placeholder: "headphones" }],
        },
        "http://example.test",
      ),
    ).toMatchObject({
      kind: "safe-get",
      targetPath: "/search",
    });

    expect(
      classifyForm(
        {
          action: "/account/profile",
          method: "post",
          fields: [{ label: "Display name", name: "displayName", type: "text", placeholder: undefined }],
        },
        "http://example.test",
      ),
    ).toMatchObject({
      kind: "risky",
    });
  });

  it("builds checkpoints from the visible page structure", () => {
    expect(
      buildPageCheckpoints({
        path: "/",
        title: "Home",
        authProfile: "public",
        headings: ["Home"],
        buttons: ["Search"],
        navItems: ["Pricing"],
        links: ["/pricing"],
        forms: [
          {
            action: "/search",
            method: "get",
            fields: [{ label: "Search", name: "q", type: "search", placeholder: "headphones" }],
          },
        ],
        errors: [],
        authActive: false,
      }),
    ).toContain("Form fields available: Search");
  });
});
