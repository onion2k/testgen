import { expect, test } from "@playwright/test";
import { AdventPage } from "../page-objects/advent.page.js";

test.describe("public tests", () => {
  test("Advent experiment shows heading", async ({ page }) => {
    const advent = new AdventPage(page);
    await page.goto("/experiments/advent");
    await expect(page).toHaveURL(new RegExp("/experiments/advent"));
    await expect(advent.advent).toBeVisible();
  });
});
