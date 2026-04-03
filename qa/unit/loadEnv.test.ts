import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { loadEnv } from "../../src/config/loadEnv.js";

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
