import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { buildPrompt } from "../../src/ai/buildPrompt.js";
import { invokeCliProvider } from "../../src/ai/invokeCliProvider.js";
import { renderAllOutputs } from "../../src/render/renderAll.js";
import { writeTextFile } from "../../src/shared/fs.js";
import { resolveAppPaths } from "../../src/shared/paths.js";
import { testSpecListSchema } from "../../src/tests/schema.js";
import { writeTestSpecs } from "../../src/tests/store.js";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("generate flow", () => {
  it("runs stub AI, stores validated specs, and renders outputs from crawl data", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-generate-"));
    tempDirs.push(tempDir);

    const env = {
      baseUrl: "http://example.test",
      authEmail: undefined,
      authPassword: undefined,
      aiCommand: `node ${path.resolve("qa/fixtures/stub-ai-cli.mjs")}`,
      aiPromptPath: path.join(tempDir, "artifacts/current/ai-prompt.txt"),
      aiOutputPath: path.join(tempDir, "artifacts/current/ai-output.json"),
      crawlMaxPages: 5,
      authStatePath: path.join(tempDir, "playwright/.auth/user.json"),
      generatedOutputRoot: path.join(tempDir, ".testgen/sites"),
    };
    const paths = resolveAppPaths(env, tempDir);
    const crawlGraph = {
      baseUrl: env.baseUrl,
      authProfiles: ["public"],
      visitedAt: new Date().toISOString(),
      pages: [
        {
          path: "/",
          title: "Home",
          authProfile: "public",
          canonicalUrl: env.baseUrl,
          headings: ["Home"],
          buttons: ["Search"],
          navItems: ["Pricing"],
          links: ["/pricing"],
          forms: [],
          errors: [],
          authActive: false,
        },
        {
          path: "/pricing",
          title: "Pricing",
          authProfile: "public",
          canonicalUrl: `${env.baseUrl}/pricing`,
          headings: ["Pricing"],
          buttons: ["Start trial"],
          navItems: ["Home"],
          links: ["/"],
          forms: [],
          errors: [],
          authActive: false,
        },
      ],
    };
    const prompt = await buildPrompt({
      mode: "generate",
      baseUrl: env.baseUrl,
      crawlGraph,
      existingTests: [],
      hints: [],
    });

    await writeTextFile(env.aiPromptPath, prompt);
    const rawOutput = await invokeCliProvider(env.aiCommand, prompt, {
      promptPath: env.aiPromptPath,
      outputPath: env.aiOutputPath,
    });
    const parsed = testSpecListSchema.parse(rawOutput);

    await writeTestSpecs(paths, parsed);
    await renderAllOutputs(paths, parsed);

    expect(crawlGraph.pages.length).toBe(2);
    expect(await fs.readFile(path.join(paths.testgenSpecDir, "generated-home-nav.test.json"), "utf8")).toContain("Generated home pricing navigation");
    expect(await fs.readFile(path.join(paths.siteTestSpecDir, "generated-home-nav.spec.ts"), "utf8")).toContain("test.describe");
    expect(await fs.readFile(path.join(paths.siteTestPageObjectsDir, "home.page.ts"), "utf8")).toContain("export class HomePage");
  });
});
