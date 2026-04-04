import path from "node:path";

import type { AppPaths } from "../shared/paths.js";

function toImportPath(fromDir: string, targetPath: string): string {
  const relativePath = path.relative(fromDir, targetPath).replace(/\\/g, "/");
  return relativePath.startsWith(".") ? relativePath : `./${relativePath}`;
}

export function renderAuthSetup(paths: AppPaths): string {
  const fromDir = paths.siteTestSupportDir;
  const loadEnvImport = toImportPath(fromDir, path.join(paths.rootDir, "src/config/loadEnv.js"));
  const authenticateImport = toImportPath(fromDir, path.join(paths.rootDir, "src/crawl/authenticate.js"));
  const resolvePathsImport = toImportPath(fromDir, path.join(paths.rootDir, "src/shared/paths.js"));

  return `import { loadEnv, loadSiteConfig } from ${JSON.stringify(loadEnvImport)};
import { authenticateProfilesIfNeeded } from ${JSON.stringify(authenticateImport)};
import { getAuthStatePath, resolveAppPaths } from ${JSON.stringify(resolvePathsImport)};

const authStatePromises = new Map<string, Promise<string>>();

export function ensureAuthState(profile: string): Promise<string> {
  const existing = authStatePromises.get(profile);
  if (existing) {
    return existing;
  }

  const pending = (async () => {
    const cwd = process.cwd();
    const env = loadEnv(cwd);
    const paths = resolveAppPaths(env, cwd);
    const siteConfig = await loadSiteConfig(cwd);
    await authenticateProfilesIfNeeded(env, paths, siteConfig, true, [profile]);
    return getAuthStatePath(paths, profile);
  })();

  authStatePromises.set(profile, pending);
  return pending;
}
`;
}
