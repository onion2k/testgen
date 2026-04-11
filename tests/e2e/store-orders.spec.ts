import { test } from "@playwright/test";

import {
  addStandardItemsToBasket,
  addVipItemToBasket,
  customerUser,
  expectOrderInHistory,
  fillPayment,
  fillShipping,
  login,
  placeOrder,
  proceedToShipping,
  resetDemo,
  vipUser,
} from "./helpers/store.js";

test.describe("store orders", () => {
  test.beforeEach(async ({ page }) => {
    await resetDemo(page);
  });

  test("views previous customer orders", async ({ page }) => {
    await login(page, customerUser);
    await addStandardItemsToBasket(page);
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

    const orderReference = await placeOrder(page);
    await expectOrderInHistory(page, orderReference, "£225.00", customerUser.email);
  });

  test("views previous VIP orders", async ({ page }) => {
    await login(page, vipUser);
    await addVipItemToBasket(page);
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

    const orderReference = await placeOrder(page);
    await expectOrderInHistory(page, orderReference, "£211.00", vipUser.email);
  });
});
