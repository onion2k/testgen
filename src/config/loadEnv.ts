import path from "node:path";
import { pathToFileURL } from "node:url";
import dotenv from "dotenv";

import type { LoadedEnv, SiteConfig } from "./types.js";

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

export async function loadSiteConfig(configPath?: string): Promise<SiteConfig | undefined> {
  if (!configPath) {
    return undefined;
  }

  const moduleUrl = pathToFileURL(path.resolve(configPath)).href;
  const imported = await import(moduleUrl);
  return (imported.default ?? imported.siteConfig) as SiteConfig | undefined;
}
