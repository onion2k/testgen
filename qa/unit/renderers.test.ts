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

    expect(rendered).toContain('import { ensureAuthState } from "../support/auth.setup.js"');
    expect(rendered).toContain("await ensureAuthState(authProfile)");
    expect(rendered).toContain('storageState: storageStatePath');
    expect(rendered).toContain('test.describe("customer authenticated tests"');
    expect(rendered).toContain("let home: HomePage | undefined;");
    expect(rendered).toContain("const getHomePage = () => (home ??= new HomePage(page));");
    expect(rendered).not.toContain("const home = new HomePage(page);");
  });

  it("deduplicates repeated locator getters in page objects", () => {
    const pageObject = renderPageObject({
      pageId: "checkout",
      pageName: "Checkout",
      pagePath: "/checkout",
      targets: [
        {
          pageId: "checkout",
          pageName: "Checkout",
          pagePath: "/checkout",
          locatorId: "next-step-1",
          locatorName: "Next",
          locatorType: "role",
          locatorValue: "button",
          exact: true,
        },
        {
          pageId: "checkout",
          pageName: "Checkout",
          pagePath: "/checkout",
          locatorId: "next-step-2",
          locatorName: "Next",
          locatorType: "role",
          locatorValue: "button",
          exact: true,
        },
      ],
    });

    expect(pageObject.match(/get next\(\)/g)).toHaveLength(1);
  });
});
