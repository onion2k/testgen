import { expect, test } from "@playwright/test";
import { DiscoDucksPage } from "../page-objects/disco.page.js";

test.describe("public tests", () => {
  test("Disco Ducks experiment shows heading", async ({ page }) => {
    const discoDucks = new DiscoDucksPage(page);
    await page.goto("/experiments/disco");
    await expect(page).toHaveURL(new RegExp("/experiments/disco"));
    await expect(discoDucks.discoDucks).toBeVisible();
  });
});
