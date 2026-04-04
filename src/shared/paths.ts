import path from "node:path";

import type { ArtifactRunContext, LoadedEnv } from "../config/types.js";

export interface AppPaths {
  rootDir: string;
  siteKey: string;
  siteDir: string;
  testgenDataDir: string;
  testgenSpecDir: string;
  siteTestsDir: string;
  siteTestSpecDir: string;
  siteTestPageObjectsDir: string;
  siteTestSupportDir: string;
  artifactsDir: string;
  authStateDir: string;
  authStatePath: string;
}

export function deriveSiteKey(baseUrl: string): string {
  const url = new URL(baseUrl);
  const hostPart = url.hostname.replace(/[^a-z0-9.-]+/gi, "-").replace(/\.+/g, "-").toLowerCase();
  const portPart = url.port ? `-${url.port}` : "";
  const pathPart = url.pathname
    .replace(/[^a-z0-9/.-]+/gi, "-")
    .replace(/^\/+|\/+$/g, "")
    .replace(/[/.]+/g, "-")
    .toLowerCase();

  return [hostPart + portPart, pathPart].filter(Boolean).join("__");
}

export function resolveAppPaths(env: LoadedEnv, cwd: string = process.cwd()): AppPaths {
  const siteKey = deriveSiteKey(env.baseUrl);
  const siteDir = path.join(env.generatedOutputRoot, siteKey);
  const testgenDataDir = path.join(siteDir, "testgen-data");
  const siteTestsDir = path.join(siteDir, "site-tests");
  return {
    rootDir: cwd,
    siteKey,
    siteDir,
    testgenDataDir,
    testgenSpecDir: path.join(testgenDataDir, "test-specs"),
    siteTestsDir,
    siteTestSpecDir: path.join(siteTestsDir, "specs"),
    siteTestPageObjectsDir: path.join(siteTestsDir, "page-objects"),
    siteTestSupportDir: path.join(siteTestsDir, "support"),
    artifactsDir: path.join(siteDir, "artifacts/runs"),
    authStateDir: path.join(testgenDataDir, "playwright/.auth"),
    authStatePath: path.join(testgenDataDir, "playwright/.auth/user.json"),
  };
}

export function getAuthStatePath(paths: AppPaths, profile: string): string {
  return path.join(paths.authStateDir, `${profile}.json`);
}

export function createRunContext(paths: AppPaths, now: Date = new Date()): ArtifactRunContext {
  const runId = now.toISOString().replace(/[:.]/g, "-");
  return {
    runId,
    runDir: path.join(paths.artifactsDir, runId),
  };
}
