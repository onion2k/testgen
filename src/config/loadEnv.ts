import path from "node:path";
import { pathToFileURL } from "node:url";
import dotenv from "dotenv";
import { pathExists } from "../shared/fs.js";

import type { LoadedEnv, SiteConfig } from "./types.js";

const DEFAULT_SITE_CONFIG_FILES = ["site.config.ts", "site.config.js", "site.config.mjs", "site.config.cjs"] as const;

export function loadEnv(cwd: string = process.cwd(), overrides: Partial<Pick<LoadedEnv, "baseUrl">> = {}): LoadedEnv {
  dotenv.config({ path: path.join(cwd, ".env"), override: true });

  const baseUrl = overrides.baseUrl ?? process.env.BASE_URL;
  if (!baseUrl) {
    throw new Error("BASE_URL is required. Set it in .env or pass --base-url.");
  }

  return {
    baseUrl,
    authEmail: process.env.AUTH_EMAIL,
    authPassword: process.env.AUTH_PASSWORD,
    aiCommand: process.env.AI_COMMAND ?? "",
    aiPromptPath: path.resolve(cwd, process.env.AI_PROMPT_PATH ?? "./artifacts/current/ai-prompt.txt"),
    aiOutputPath: path.resolve(cwd, process.env.AI_OUTPUT_PATH ?? "./artifacts/current/ai-output.json"),
    crawlMaxPages: Number(process.env.CRAWL_MAX_PAGES ?? "25"),
    authStatePath: path.resolve(cwd, process.env.AUTH_STATE_PATH ?? "./playwright/.auth/user.json"),
    generatedOutputRoot: path.resolve(cwd, process.env.GENERATED_OUTPUT_ROOT ?? "./.testgen/sites"),
  };
}

export async function resolveSiteConfigPath(cwd: string = process.cwd(), configPath?: string): Promise<string | undefined> {
  if (configPath) {
    return path.resolve(cwd, configPath);
  }

  for (const candidate of DEFAULT_SITE_CONFIG_FILES) {
    const candidatePath = path.resolve(cwd, candidate);
    if (await pathExists(candidatePath)) {
      return candidatePath;
    }
  }

  return undefined;
}

export async function loadSiteConfig(cwd: string = process.cwd(), configPath?: string): Promise<SiteConfig | undefined> {
  const resolvedConfigPath = await resolveSiteConfigPath(cwd, configPath);
  if (!resolvedConfigPath) {
    return undefined;
  }

  const moduleUrl = pathToFileURL(resolvedConfigPath).href;
  const imported = await import(moduleUrl);
  return (imported.default ?? imported.siteConfig) as SiteConfig | undefined;
}
