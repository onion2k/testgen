import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { repairFailedTests } from "../../src/tests/repair.js";
import { resolveAppPaths } from "../../src/shared/paths.js";
import { createSampleSpec } from "../fixtures/sampleSpec.js";
import { writeTestSpecs } from "../../src/tests/store.js";

vi.mock("node:child_process", async () => {
  const actual = await vi.importActual<typeof import("node:child_process")>("node:child_process");
  return {
    ...actual,
    spawn: (command: string, args?: string[]) => {
      if (command === "npx") {
        const events: Record<string, Array<(...values: unknown[]) => void>> = {};
        queueMicrotask(() => {
          for (const listener of events.exit ?? []) {
            listener(1);
          }
        });
        return {
          on(event: string, listener: (...values: unknown[]) => void) {
            events[event] = events[event] ?? [];
            events[event].push(listener);
            return this;
          },
        };
      }
      return actual.spawn(command, args, { shell: true });
    },
  };
});

const tempDirs: string[] = [];
const originalCwd = process.cwd();

afterEach(async () => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("repair flow", () => {
  it("updates a failing test spec from AI output and writes a repair summary", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-repair-"));
    tempDirs.push(tempDir);
    process.chdir(tempDir);

    const env = {
      baseUrl: "http://example.test",
      authEmail: undefined,
      authPassword: undefined,
      aiCommand: `node ${path.resolve("/Users/christopherneale/projects/testgen/qa/fixtures/stub-ai-cli.mjs")}`,
      aiPromptPath: path.join(tempDir, "artifacts/current/ai-prompt.txt"),
      aiOutputPath: path.join(tempDir, "artifacts/current/ai-output.json"),
      crawlMaxPages: 5,
      authStatePath: path.join(tempDir, "playwright/.auth/user.json"),
      generatedOutputRoot: path.join(tempDir, ".testgen/sites"),
    };
    const paths = resolveAppPaths(env, tempDir);
    await writeTestSpecs(paths, [createSampleSpec()]);
    await fs.mkdir(paths.siteTestSpecDir, { recursive: true });
    await fs.writeFile(path.join(paths.siteTestSpecDir, "home-nav.spec.ts"), "export {};\n", "utf8");
    await fs.mkdir(path.join(tempDir, "artifacts"), { recursive: true });
    await fs.writeFile(
      path.join(tempDir, "artifacts/playwright-report.json"),
      JSON.stringify({
        suites: [
          {
            specs: [
              {
                title: "Home navigation reaches pricing",
                tests: [
                  {
                    results: [
                      {
                        status: "failed",
                        error: { message: "Locator changed" },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      }),
      "utf8",
    );

    const repaired = await repairFailedTests({
      paths,
      baseUrl: env.baseUrl,
      aiCommand: env.aiCommand,
      promptPath: env.aiPromptPath,
      outputPath: env.aiOutputPath,
      runDir: path.join(tempDir, "artifacts/runs/repair-run"),
      hints: [],
      crawlGraph: {
        baseUrl: env.baseUrl,
        authProfiles: ["public"],
        visitedAt: new Date().toISOString(),
        pages: [],
      },
      testFilter: undefined,
    });

    expect(repaired.length).toBe(1);
    expect(repaired[0]?.metadata.repairHistory.length).toBe(1);
    expect(await fs.readFile(path.join(paths.siteTestSpecDir, "home-nav.spec.ts"), "utf8")).toContain("Generated home pricing navigation");
  });
});
