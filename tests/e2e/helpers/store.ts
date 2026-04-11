import { expect, type Page } from "@playwright/test";

export const customerUser = {
  email: "customer@example.com",
  password: "password123",
  displayName: "Casey Customer",
};

export const vipUser = {
  email: "vip@example.com",
  password: "VHjQbB^JeXb$kJ5!",
  displayName: "Val VIP",
};

export async function resetDemo(page: Page) {
  await page.goto("/reset");
  await expect(page).toHaveURL(/\/$/);
}

export async function login(page: Page, user: { email: string; password: string; displayName: string }) {
  await page.goto("/login");
  await page.getByTestId("login-username").fill(user.email);
  await page.getByTestId("login-password").fill(user.password);
  await page.getByTestId("login-submit").click();

  await expect(page).not.toHaveURL(/\/login$/);
  await expect(page.getByText(`Signed in as ${user.displayName}`)).toBeVisible();
}

export async function addStandardItemsToBasket(page: Page) {
  await page.goto("/shop");
  await page.getByTestId("add-to-cart-wireless-headset").click();
  await page.getByTestId("add-to-cart-smart-lamp").click();
}

export async function addVipItemToBasket(page: Page) {
  await page.goto("/vip");
  await page.getByTestId("add-to-cart-vip-travel-pack").click();
}

export async function expectBasketSummary(page: Page, values: string[]) {
  const basketSummary = page.getByRole("complementary");
  for (const value of values) {
    await expect(basketSummary).toContainText(value);
  }
}

export async function proceedToShipping(page: Page, expectedBasketValues: string[]) {
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  for (const value of expectedBasketValues) {
    await expect(page.getByText(value)).toBeVisible();
  }
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Step 2 of 4")).toBeVisible();
}

export async function fillShipping(page: Page, details: { name: string; email: string; address: string; city: string; postcode: string }) {
  await page.getByRole("textbox", { name: "Full name" }).fill(details.name);
  await page.getByRole("textbox", { name: "Email" }).fill(details.email);
  await page.getByRole("textbox", { name: "Address line 1" }).fill(details.address);
  await page.getByRole("textbox", { name: "City" }).fill(details.city);
  await page.getByRole("textbox", { name: "Postcode" }).fill(details.postcode);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Step 3 of 4")).toBeVisible();
}

export async function fillPayment(page: Page, details: { nameOnCard: string; cardNumber: string; expiry: string; cvv: string }) {
  await page.getByRole("textbox", { name: "Name on card" }).fill(details.nameOnCard);
  await page.getByRole("textbox", { name: "Card number" }).fill(details.cardNumber);
  await page.getByRole("textbox", { name: "Expiry" }).fill(details.expiry);
  await page.getByRole("textbox", { name: "CVV" }).fill(details.cvv);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Step 4 of 4")).toBeVisible();
}

export async function placeOrder(page: Page) {
  const referenceText = page.locator("main").getByText("Reference:");
  await page.getByTestId("place-order-button").click();
  await expect(page.getByRole("heading", { name: "Order confirmed" })).toBeVisible();
  await expect(referenceText).toBeVisible();
  return (await referenceText.textContent())?.match(/ORD-\d+/)?.[0] ?? "";
}

export async function expectOrderInHistory(page: Page, reference: string, total: string, email: string) {
  await page.goto("/orders");
  const orderCard = page.locator("article").filter({
    has: page.getByRole("heading", { name: reference }),
  });

  await expect(page.getByRole("heading", { name: "Order history" })).toBeVisible();
  await expect(page.getByRole("heading", { name: reference })).toBeVisible();
  await expect(orderCard).toContainText(total);
  await expect(orderCard).toContainText(email);
}
