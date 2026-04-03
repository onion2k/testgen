import { describe, expect, it } from "vitest";

import { renderAllOutputs } from "../../src/render/renderAll.js";
import { resolveAppPaths } from "../../src/shared/paths.js";
import type { TestSpec } from "../../src/tests/schema.js";
import { createSampleSpec } from "../fixtures/sampleSpec.js";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { deriveSiteKey } from "../../src/shared/paths.js";

function createVariantSpec(): TestSpec {
  return {
    ...createSampleSpec(),
    id: "home-copy",
    name: "Home copy test",
    assertions: [
      {
        id: "assert-heading-text",
        type: "assertText",
        target: {
          pageId: "home",
          pageName: "Home",
          pagePath: "/",
          locatorId: "hero-heading",
          locatorName: "Hero Heading",
          locatorType: "text",
          locatorValue: "Home",
          exact: true,
        },
        value: "Home",
      },
    ],
  };
}

describe("merged page object rendering", () => {
  it("keeps locators needed by multiple specs on the same page", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-merge-"));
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
    const baseSpec = createSampleSpec();
    const variantSpec = createVariantSpec();

    await renderAllOutputs(paths, [baseSpec, variantSpec]);
    const pageObject = await fs.readFile(path.join(paths.siteTestPageObjectsDir, "home.page.ts"), "utf8");

    expect(pageObject).toContain("get pricing()");
    expect(pageObject).toContain("get heroHeading()");

    await fs.rm(tempDir, { recursive: true, force: true });
  });
});

describe("deriveSiteKey", () => {
  it("creates a stable site-specific workspace key from the base url", () => {
    expect(deriveSiteKey("https://example.com/experiments")).toBe("example-com__experiments");
  });
});
