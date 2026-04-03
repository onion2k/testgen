import { describe, expect, it } from "vitest";

import { isSameOrigin, normalizePath, shouldVisitPath } from "../../src/shared/url.js";

describe("url helpers", () => {
  it("normalizes paths and strips trailing slashes", () => {
    expect(normalizePath("https://example.com/pricing/", "https://example.com")).toBe("/pricing");
  });

  it("checks same origin links", () => {
    expect(isSameOrigin("https://example.com/about", "https://example.com")).toBe(true);
    expect(isSameOrigin("https://other.com/about", "https://example.com")).toBe(false);
  });

  it("filters excluded paths", () => {
    expect(shouldVisitPath("/account/settings", ["/account"])).toBe(false);
  });
});
