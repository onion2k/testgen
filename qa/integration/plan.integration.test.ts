import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { buildJourneyPlanPrompt } from "../../src/ai/buildJourneyPlanPrompt.js";
import { invokeCliTextProvider } from "../../src/ai/invokeCliProvider.js";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("plan flow", () => {
  it("builds and invokes a text-based journey planning prompt", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-plan-"));
    tempDirs.push(tempDir);

    const prompt = buildJourneyPlanPrompt({
      baseUrl: "http://example.test",
      crawlGraph: {
        baseUrl: "http://example.test",
        authProfiles: ["public", "customer"],
        visitedAt: new Date().toISOString(),
        pages: [
          {
            path: "/",
            title: "Home",
            authProfile: "public",
            headings: ["Home"],
            buttons: [],
            navItems: ["Blog", "Experiments"],
            links: ["/blog", "/experiments"],
            forms: [],
            errors: [],
            authActive: false,
          },
        ],
      },
      hints: ["focus on the main user flows"],
    });

    const plan = await invokeCliTextProvider(
      `node ${path.resolve("qa/fixtures/stub-plan-cli.mjs")}`,
      prompt,
      {
        promptPath: path.join(tempDir, "artifacts/current/prompt.txt"),
        outputPath: path.join(tempDir, "artifacts/current/plan.md"),
      },
    );

    expect(prompt).toContain("Focus on end-to-end user journeys");
    expect(plan).toContain("# Journey Plan");
    expect(plan).toContain("Homepage to experiments");
  });
});
