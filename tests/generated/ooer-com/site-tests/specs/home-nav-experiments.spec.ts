import { expect, test } from "@playwright/test";
import { HomePage } from "../page-objects/home.page.js";

test.describe("public tests", () => {
  test("Home navigates to experiments", async ({ page }) => {
    const home = new HomePage(page);
    await page.goto("/");
    await home.experiments.click();
    await expect(page).toHaveURL(new RegExp("/experiments"));
  });
});
