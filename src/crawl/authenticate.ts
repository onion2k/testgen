import path from "node:path";
import { chromium, type Page } from "@playwright/test";

import type { AppPaths } from "../shared/paths.js";
import type { AuthProfileConfig, LoadedEnv, LoginRecipe, SiteConfig } from "../config/types.js";
import { ensureDir, pathExists } from "../shared/fs.js";
import { getAuthStatePath } from "../shared/paths.js";

const AUTH_ENTRY_TERMS = [
  "login",
  "log in",
  "sign in",
  "signin",
  "account",
  "my account",
  "admin",
] as const;

export interface AuthEntryCandidate {
  href: string;
  score: number;
}

export interface AuthSession {
  profile: string;
  storageStatePath: string;
}

export interface AuthProgressReporter {
  (message: string): void;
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
  reportProgress?: AuthProgressReporter,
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
      reportProgress?.(`Reusing auth state for profile ${profile}`);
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

    reportProgress?.(`Logging in with profile ${profile}`);
    await performLogin(profile, storageStatePath, env, config.login, credentials.email, credentials.password, reportProgress);
    reportProgress?.(`Saved auth state for profile ${profile}`);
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
  profile: string,
  storageStatePath: string,
  env: LoadedEnv,
  recipe: LoginRecipe,
  email: string,
  password: string,
  reportProgress?: AuthProgressReporter,
): Promise<void> {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const loginUrl = await navigateToLoginEntry(page, env, recipe, reportProgress);

  try {
    if (recipe.cookieConsentSelector) {
      reportProgress?.(`Checking cookie consent on ${loginUrl}`);
      const cookieButton = page.locator(recipe.cookieConsentSelector).first();
      if (await cookieButton.isVisible().catch(() => false)) {
        await cookieButton.click();
      }
    }

    try {
      reportProgress?.(`Filling login form for profile ${profile} at ${page.url()}`);
      await page.locator(recipe.emailSelector).fill(email);
      await page.locator(recipe.passwordSelector).fill(password);
      await page.locator(recipe.submitSelector).click();
    } catch (error) {
      const title = await page.title().catch(() => "");
      const currentUrl = page.url();
      throw new Error(
        `Auth login failed for profile ${profile}.\n` +
          `Configured login URL: ${loginUrl}\n` +
          `Current page URL: ${currentUrl}\n` +
          `Current page title: ${title || "<unknown>"}\n` +
          `Email selector: ${recipe.emailSelector}\n` +
          `Password selector: ${recipe.passwordSelector}\n` +
          `Submit selector: ${recipe.submitSelector}\n\n` +
          `The configured login page or selectors do not match the app.\n` +
          `Original error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    if (recipe.successSelector) {
      reportProgress?.(`Waiting for success selector ${recipe.successSelector}`);
      await page.locator(recipe.successSelector).waitFor();
    } else if (recipe.successUrlPattern) {
      reportProgress?.(`Waiting for URL matching ${recipe.successUrlPattern}`);
      await page.waitForURL(`**${recipe.successUrlPattern}**`);
    } else {
      reportProgress?.("Waiting for post-login network idle");
      await page.waitForLoadState("networkidle");
    }

    await ensureDir(path.dirname(storageStatePath));
    await context.storageState({ path: storageStatePath });
  } finally {
    await browser.close();
  }
}

async function navigateToLoginEntry(
  page: Page,
  env: LoadedEnv,
  recipe: LoginRecipe,
  reportProgress?: AuthProgressReporter,
): Promise<string> {
  if (recipe.loginUrl) {
    const configuredLoginUrl = new URL(recipe.loginUrl, env.baseUrl).toString();
    reportProgress?.(`Opening configured login URL ${configuredLoginUrl}`);
    await page.goto(configuredLoginUrl, { waitUntil: "domcontentloaded" });
    return configuredLoginUrl;
  }

  reportProgress?.(`Opening public entry ${env.baseUrl} to discover sign-in`);
  await page.goto(env.baseUrl, { waitUntil: "domcontentloaded" });

  if (await hasVisibleLoginForm(page, recipe)) {
    reportProgress?.(`Found login form directly on ${page.url()}`);
    return page.url();
  }

  const candidates = await discoverAuthEntryCandidates(page, env.baseUrl);
  reportProgress?.(
    candidates.length > 0
      ? `Trying ${candidates.length} discovered sign-in candidate(s)`
      : "No sign-in links discovered from the public entry page",
  );
  for (const candidate of candidates) {
    reportProgress?.(`Opening sign-in candidate ${candidate}`);
    await page.goto(candidate, { waitUntil: "domcontentloaded" });
    if (await hasVisibleLoginForm(page, recipe)) {
      reportProgress?.(`Found login form at ${candidate}`);
      return candidate;
    }
  }

  throw new Error(
    `Could not discover a login entry point from ${env.baseUrl}.\n` +
      `No visible login form matched selectors ${recipe.emailSelector} / ${recipe.passwordSelector}, ` +
      `and no same-origin sign-in links were found.\n` +
      `Set loginUrl explicitly in site config if the login route cannot be discovered from public pages.`,
  );
}

async function hasVisibleLoginForm(page: Page, recipe: LoginRecipe): Promise<boolean> {
  const emailField = page.locator(recipe.emailSelector).first();
  const passwordField = page.locator(recipe.passwordSelector).first();
  const emailVisible = await emailField.isVisible().catch(() => false);
  const passwordVisible = await passwordField.isVisible().catch(() => false);
  return emailVisible && passwordVisible;
}

async function discoverAuthEntryCandidates(
  page: Page,
  baseUrl: string,
): Promise<string[]> {
  const baseOrigin = new URL(baseUrl).origin;
  const candidates = await page.evaluate((terms) => {
    const links = Array.from(document.querySelectorAll("a[href]"));
    return links
      .map((link) => {
        const anchor = link as HTMLAnchorElement;
        const parts = [
          anchor.textContent?.trim() ?? "",
          anchor.getAttribute("aria-label") ?? "",
          anchor.getAttribute("title") ?? "",
          anchor.getAttribute("data-testid") ?? "",
          anchor.getAttribute("href") ?? "",
        ]
          .join(" ")
          .toLowerCase();

        const score = terms.reduce((total, term) => total + (parts.includes(term) ? 1 : 0), 0);
        return {
          href: anchor.href,
          score,
        };
      })
      .filter((candidate) => candidate.href && candidate.score > 0)
      .sort((left, right) => right.score - left.score)
      .map((candidate) => ({
        href: candidate.href,
        score: candidate.score,
      }));
  }, [...AUTH_ENTRY_TERMS]);

  return rankAuthEntryCandidates(candidates, baseOrigin, baseUrl);
}

export function rankAuthEntryCandidates(
  candidates: AuthEntryCandidate[],
  baseOrigin: string,
  baseUrl: string,
): string[] {
  const seen = new Set<string>();
  const sameOriginCandidates: string[] = [];

  for (const candidate of candidates) {
    try {
      const url = new URL(candidate.href, baseUrl);
      if (url.origin !== baseOrigin) {
        continue;
      }
      const normalized = url.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        sameOriginCandidates.push(normalized);
      }
    } catch {
      continue;
    }
  }

  return sameOriginCandidates.slice(0, 8);
}
