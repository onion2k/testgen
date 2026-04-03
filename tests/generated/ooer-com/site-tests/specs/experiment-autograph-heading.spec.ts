import { expect, test } from "@playwright/test";
import { AutographPage } from "../page-objects/autograph.page.js";

test.describe("public tests", () => {
  test("Autograph experiment shows heading", async ({ page }) => {
    const autograph = new AutographPage(page);
    await page.goto("/experiments/autograph");
    await expect(page).toHaveURL(new RegExp("/experiments/autograph"));
    await expect(autograph.autograph).toBeVisible();
  });
});
