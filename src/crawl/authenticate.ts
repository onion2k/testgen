import path from "node:path";
import { chromium } from "@playwright/test";

import type { AppPaths } from "../shared/paths.js";
import type { AuthProfileConfig, LoadedEnv, LoginRecipe, SiteConfig } from "../config/types.js";
import { ensureDir, pathExists } from "../shared/fs.js";
import { getAuthStatePath } from "../shared/paths.js";

export interface AuthSession {
  profile: string;
  storageStatePath: string;
}

export function resolveAuthProfiles(siteConfig: SiteConfig | undefined): Record<string, AuthProfileConfig> {
  if (siteConfig?.authProfiles && Object.keys(siteConfig.authProfiles).length > 0) {
    return siteConfig.authProfiles;
  }

  if (siteConfig?.login) {
    return {
      default: {
        login: siteConfig.login,
      },
    };
  }

  return {};
}

export async function authenticateProfilesIfNeeded(
  env: LoadedEnv,
  paths: AppPaths,
  siteConfig: SiteConfig | undefined,
  enabled: boolean,
  requestedProfiles: string[] = [],
): Promise<AuthSession[]> {
  if (!enabled) {
    return [];
  }

  const configuredProfiles = resolveAuthProfiles(siteConfig);
  const profileNames = requestedProfiles.length > 0 ? requestedProfiles : Object.keys(configuredProfiles);

  if (profileNames.length === 0) {
    throw new Error(
      "Auth requested but no site login config was provided. Create site.config.ts with authProfiles or a login recipe, or pass --site-config <path>.",
    );
  }

  for (const profile of profileNames) {
    if (!configuredProfiles[profile]) {
      throw new Error(`Unknown auth profile: ${profile}. Available profiles: ${Object.keys(configuredProfiles).join(", ")}`);
    }
  }

  const sessions: AuthSession[] = [];

  for (const profile of profileNames) {
    const config = configuredProfiles[profile];
    const storageStatePath = getAuthStatePath(paths, profile);
    const existingState = await pathExists(storageStatePath);
    if (existingState) {
      sessions.push({ profile, storageStatePath });
      continue;
    }

    if (!config?.login) {
      throw new Error(`Auth profile ${profile} is missing a login recipe in site config.`);
    }

    const credentials = resolveCredentials(env, config);
    if (!credentials.email || !credentials.password) {
      const emailEnvVar = config.emailEnvVar ?? "AUTH_EMAIL";
      const passwordEnvVar = config.passwordEnvVar ?? "AUTH_PASSWORD";
      throw new Error(`Auth profile ${profile} is missing credentials. Set ${emailEnvVar} and ${passwordEnvVar}.`);
    }

    await performLogin(storageStatePath, env, config.login, credentials.email, credentials.password);
    sessions.push({ profile, storageStatePath });
  }

  return sessions;
}

function resolveCredentials(
  env: LoadedEnv,
  config: AuthProfileConfig,
): { email: string | undefined; password: string | undefined } {
  const emailEnvVar = config.emailEnvVar;
  const passwordEnvVar = config.passwordEnvVar;

  return {
    email: emailEnvVar ? process.env[emailEnvVar] : env.authEmail,
    password: passwordEnvVar ? process.env[passwordEnvVar] : env.authPassword,
  };
}

async function performLogin(
  storageStatePath: string,
  env: LoadedEnv,
  recipe: LoginRecipe,
  email: string,
  password: string,
): Promise<void> {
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

    await page.locator(recipe.emailSelector).fill(email);
    await page.locator(recipe.passwordSelector).fill(password);
    await page.locator(recipe.submitSelector).click();

    if (recipe.successSelector) {
      await page.locator(recipe.successSelector).waitFor();
    } else if (recipe.successUrlPattern) {
      await page.waitForURL(`**${recipe.successUrlPattern}**`);
    } else {
      await page.waitForLoadState("networkidle");
    }

    await ensureDir(path.dirname(storageStatePath));
    await context.storageState({ path: storageStatePath });
  } finally {
    await browser.close();
  }
}
