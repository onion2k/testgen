import { expect, test } from "@playwright/test";

import { resetDemo, login, vipUser } from "./helpers/store.js";

test.describe("store browsing", () => {
  test.beforeEach(async ({ page }) => {
    await resetDemo(page);
  });

  test("views the home page", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /Upgrade your workspace/i })).toBeVisible();
    await expect(page.getByRole("link", { name: "Shop now" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Explore VIP picks" })).toBeVisible();
  });

  test("views the shop items", async ({ page }) => {
    await page.goto("/shop");
    await expect(page.getByRole("heading", { name: "Shop the catalog" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Wireless Headset" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Smart Lamp" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Mechanical Keyboard" })).toBeVisible();
  });

  test("views the VIP-only items as a VIP user", async ({ page }) => {
    await login(page, vipUser);
    await page.goto("/vip");

    await expect(page.getByRole("heading", { name: "VIP-only collection" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "VIP Travel Pack" })).toBeVisible();
    await expect(page.getByTestId("add-to-cart-vip-travel-pack")).toBeVisible();
  });
});
