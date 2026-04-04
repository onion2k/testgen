import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { renderAllOutputs } from "../../src/render/renderAll.js";
import { resolveAppPaths } from "../../src/shared/paths.js";
import { createSampleSpec } from "../fixtures/sampleSpec.js";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("render flow", () => {
  it("updates generated test output when the stored spec changes", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-render-"));
    tempDirs.push(tempDir);
    const env = {
      baseUrl: "http://example.test",
      authEmail: undefined,
      authPassword: undefined,
      aiCommand: "node stub",
      aiPromptPath: path.join(tempDir, "artifacts/current/ai-prompt.txt"),
      aiOutputPath: path.join(tempDir, "artifacts/current/ai-output.json"),
      crawlMaxPages: 5,
      authStatePath: path.join(tempDir, "playwright/.auth/user.json"),
      generatedOutputRoot: path.join(tempDir, ".testgen/sites"),
    };
    const paths = resolveAppPaths(env, tempDir);
    const spec = createSampleSpec();

    await renderAllOutputs(paths, [spec]);
    const firstRender = await fs.readFile(path.join(paths.siteTestSpecDir, "home-nav.spec.ts"), "utf8");
    const authSetup = await fs.readFile(path.join(paths.siteTestSupportDir, "auth.setup.ts"), "utf8");

    spec.name = "Home navigation reaches updated pricing";
    await renderAllOutputs(paths, [spec]);
    const secondRender = await fs.readFile(path.join(paths.siteTestSpecDir, "home-nav.spec.ts"), "utf8");

    expect(firstRender).not.toBe(secondRender);
    expect(secondRender).toContain("updated pricing");
    expect(authSetup).toContain("authenticateProfilesIfNeeded");
  });
});
