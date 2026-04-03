import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { runGeneratedTests } from "../../src/tests/repair.js";
import { resolveAppPaths } from "../../src/shared/paths.js";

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

describe("runGeneratedTests", () => {
  it("returns a passed/failed summary from the Playwright json report", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-run-"));
    tempDirs.push(tempDir);
    process.chdir(tempDir);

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
    await fs.mkdir(paths.siteTestSpecDir, { recursive: true });
    await fs.writeFile(path.join(paths.siteTestSpecDir, "sample.spec.ts"), "export {};\n", "utf8");

    await fs.mkdir(path.join(tempDir, "artifacts"), { recursive: true });
    await fs.writeFile(
      path.join(tempDir, "artifacts/playwright-report.json"),
      JSON.stringify({
        suites: [
          {
            specs: [
              {
                title: "A",
                tests: [
                  {
                    results: [{ status: "passed" }],
                  },
                ],
              },
              {
                title: "B",
                tests: [
                  {
                    results: [{ status: "failed", error: { message: "boom" } }],
                  },
                ],
              },
            ],
          },
        ],
      }),
      "utf8",
    );

    const summary = await runGeneratedTests(paths);

    expect(summary.total).toBe(2);
    expect(summary.passed).toBe(1);
    expect(summary.failed).toBe(1);
    expect(summary.reportPath.endsWith(path.join("artifacts", "playwright-report.json"))).toBe(true);
  });
});
