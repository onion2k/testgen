import { expect, test } from "@playwright/test";

import { customerUser, login, resetDemo } from "./helpers/store.js";

test.describe("store access control", () => {
  test.beforeEach(async ({ page }) => {
    await resetDemo(page);
  });

  test("blocks anonymous and non-vip users from the VIP catalog", async ({ page }) => {
    await page.goto("/vip");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText("Sign in to continue to /vip.")).toBeVisible();

    await login(page, customerUser);
    await page.goto("/vip");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
    await expect(page.getByText(/Current user role: customer/)).toBeVisible();
  });
});
