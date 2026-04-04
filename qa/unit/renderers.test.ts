import { describe, expect, it } from "vitest";

import { renderPageObject } from "../../src/render/renderPageObject.js";
import { renderPlaywrightTest } from "../../src/render/renderPlaywrightTest.js";
import { createSampleSpec } from "../fixtures/sampleSpec.js";

describe("renderers", () => {
  it("renders compact page objects from referenced locators", () => {
    const spec = createSampleSpec();
    const clickAction = spec.actions[1];
    if (clickAction?.type !== "click") {
      throw new Error("Fixture is invalid.");
    }
    const pageObject = renderPageObject({
      pageId: "home",
      pageName: "Home",
      pagePath: "/",
      targets: [clickAction.target],
    });

    expect(pageObject).toContain("export class HomePage");
    expect(pageObject).toContain("get pricing()");
  });

  it("renders standard Playwright tests from structured specs", () => {
    const spec = createSampleSpec();
    const rendered = renderPlaywrightTest(spec);

    expect(rendered).toContain('test("Home navigation reaches pricing"');
    expect(rendered).toContain("await page.goto(\"/\")");
    expect(rendered).toContain("await expect(page).toHaveURL");
    expect(rendered).not.toContain("storageState");
  });

  it("renders role-specific storage state when authProfile is set", () => {
    const spec = {
      ...createSampleSpec(),
      requiresAuth: true,
      authProfile: "customer",
    };

    const rendered = renderPlaywrightTest(spec);

    expect(rendered).toContain('storageState: "../../testgen-data/playwright/.auth/customer.json"');
    expect(rendered).toContain('test.describe("customer authenticated tests"');
  });
});
