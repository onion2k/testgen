import { expect, test } from "@playwright/test";

import {
  addStandardItemsToBasket,
  addVipItemToBasket,
  customerUser,
  expectBasketSummary,
  fillPayment,
  fillShipping,
  login,
  placeOrder,
  proceedToShipping,
  resetDemo,
  vipUser,
} from "./helpers/store.js";

test.describe("store checkout", () => {
  test.beforeEach(async ({ page }) => {
    await resetDemo(page);
  });

  test("adds standard shop items to the basket", async ({ page }) => {
    await login(page, customerUser);
    await addStandardItemsToBasket(page);
    await expectBasketSummary(page, ["Wireless Headset", "Smart Lamp", "£213.00"]);
  });

  test("checks out a basket of shop items", async ({ page }) => {
    await login(page, customerUser);
    await addStandardItemsToBasket(page);
    await expectBasketSummary(page, ["Wireless Headset", "Smart Lamp", "£213.00"]);

    await proceedToShipping(page, ["Wireless Headset", "Smart Lamp"]);
    await fillShipping(page, {
      name: customerUser.displayName,
      email: customerUser.email,
      address: "42 Market Street",
      city: "Manchester",
      postcode: "M1 1AA",
    });
    await fillPayment(page, {
      nameOnCard: customerUser.displayName,
      cardNumber: "4242 4242 4242 4242",
      expiry: "11/29",
      cvv: "456",
    });

    await expect(page.getByText("£225.00")).toBeVisible();
    const orderReference = await placeOrder(page);
    expect(orderReference).toMatch(/^ORD-\d+$/);
  });

  test("checks out with a VIP-only item", async ({ page }) => {
    await login(page, vipUser);
    await addVipItemToBasket(page);
    await expectBasketSummary(page, ["VIP Travel Pack", "£199.00"]);

    await proceedToShipping(page, ["VIP Travel Pack"]);
    await fillShipping(page, {
      name: vipUser.displayName,
      email: vipUser.email,
      address: "1 VIP Lane",
      city: "London",
      postcode: "SW1A 1AA",
    });
    await fillPayment(page, {
      nameOnCard: vipUser.displayName,
      cardNumber: "4242 4242 4242 4242",
      expiry: "12/30",
      cvv: "123",
    });

    await expect(page.getByText("£211.00")).toBeVisible();
    const orderReference = await placeOrder(page);
    expect(orderReference).toMatch(/^ORD-\d+$/);
  });
});
