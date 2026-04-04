import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { loadEnv, loadSiteConfig, resolveSiteConfigPath } from "../../src/config/loadEnv.js";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("loadEnv", () => {
  it("loads defaults from .env and resolves app paths", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-loadenv-"));
    tempDirs.push(tempDir);
    await fs.writeFile(
      path.join(tempDir, ".env"),
      "BASE_URL=http://example.test\nAI_COMMAND=node stub\nAI_PROMPT_PATH=./tmp/prompt.txt\nAI_OUTPUT_PATH=./tmp/output.json\n",
      "utf8",
    );

    const loaded = loadEnv(tempDir);

    expect(loaded.baseUrl).toBe("http://example.test");
    expect(loaded.aiPromptPath).toBe(path.join(tempDir, "tmp/prompt.txt"));
    expect(loaded.aiOutputPath).toBe(path.join(tempDir, "tmp/output.json"));
    expect(loaded.generatedOutputRoot).toBe(path.join(tempDir, ".testgen/sites"));
  });
});

describe("resolveSiteConfigPath", () => {
  it("finds a default site.config.ts in the cwd", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-site-config-"));
    tempDirs.push(tempDir);
    await fs.writeFile(path.join(tempDir, "site.config.ts"), "export default { login: { loginUrl: '/login' } };\n", "utf8");

    await expect(resolveSiteConfigPath(tempDir)).resolves.toBe(path.join(tempDir, "site.config.ts"));
  });

  it("prefers an explicit site config path", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-site-config-explicit-"));
    tempDirs.push(tempDir);
    await fs.writeFile(path.join(tempDir, "custom-site.ts"), "export default { sitemapPaths: ['/sitemap.xml'] };\n", "utf8");

    await expect(resolveSiteConfigPath(tempDir, "./custom-site.ts")).resolves.toBe(path.join(tempDir, "custom-site.ts"));
  });
});

describe("loadSiteConfig", () => {
  it("loads the discovered default site config module", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-load-site-config-"));
    tempDirs.push(tempDir);
    await fs.writeFile(
      path.join(tempDir, "site.config.ts"),
      "export default { login: { loginUrl: '/login', emailSelector: '#email', passwordSelector: '#password', submitSelector: 'button[type=\"submit\"]' } };\n",
      "utf8",
    );

    const loaded = await loadSiteConfig(tempDir);

    expect(loaded?.login?.loginUrl).toBe("/login");
    expect(loaded?.login?.emailSelector).toBe("#email");
  });
});
