import path from "node:path";
import { chromium } from "@playwright/test";

import type { LoadedEnv, LoginRecipe, SiteConfig } from "../config/types.js";
import { ensureDir, pathExists } from "../shared/fs.js";

export async function authenticateIfNeeded(
  env: LoadedEnv,
  siteConfig: SiteConfig | undefined,
  enabled: boolean,
): Promise<string | undefined> {
  if (!enabled) {
    return undefined;
  }

  const existingState = await pathExists(env.authStatePath);
  if (existingState) {
    return env.authStatePath;
  }

  if (!siteConfig?.login) {
    throw new Error("Auth requested but no site login config was provided.");
  }
  if (!env.authEmail || !env.authPassword) {
    throw new Error("Auth requested but AUTH_EMAIL or AUTH_PASSWORD is missing.");
  }

  await performLogin(env, siteConfig.login);
  return env.authStatePath;
}

async function performLogin(env: LoadedEnv, recipe: LoginRecipe): Promise<void> {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    await page.goto(new URL(recipe.loginUrl, env.baseUrl).toString(), { waitUntil: "domcontentloaded" });

    if (recipe.cookieConsentSelector) {
      const cookieButton = page.locator(recipe.cookieConsentSelector).first();
      if (await cookieButton.isVisible().catch(() => false)) {
        await cookieButton.click();
      }
    }

    await page.locator(recipe.emailSelector).fill(env.authEmail ?? "");
    await page.locator(recipe.passwordSelector).fill(env.authPassword ?? "");
    await page.locator(recipe.submitSelector).click();

    if (recipe.successSelector) {
      await page.locator(recipe.successSelector).waitFor();
    } else if (recipe.successUrlPattern) {
      await page.waitForURL(`**${recipe.successUrlPattern}**`);
    } else {
      await page.waitForLoadState("networkidle");
    }

    await ensureDir(path.dirname(env.authStatePath));
    await context.storageState({ path: env.authStatePath });
  } finally {
    await browser.close();
  }
}
