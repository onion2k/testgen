import path from "node:path";
import fg from "fast-glob";

import fs from "fs-extra";

import { readJsonFile, writeJsonFile } from "../shared/fs.js";
import type { AppPaths } from "../shared/paths.js";
import { testSpecSchema, type TestSpec } from "./schema.js";

export async function listStoredTests(paths: AppPaths): Promise<TestSpec[]> {
  const files = await fg("*.test.json", { cwd: paths.testgenSpecDir, absolute: true });
  const specs = await Promise.all(files.map(async (file) => testSpecSchema.parse(await readJsonFile(file))));
  return specs.sort((left, right) => left.name.localeCompare(right.name));
}

export async function loadTestSpecById(paths: AppPaths, idOrName: string): Promise<TestSpec | undefined> {
  const allSpecs = await listStoredTests(paths);
  return allSpecs.find((spec) => spec.id === idOrName || spec.name === idOrName);
}

export async function writeTestSpecs(paths: AppPaths, specs: TestSpec[]): Promise<string[]> {
  const writtenFiles: string[] = [];

  for (const spec of specs) {
    const targetPath = path.join(paths.testgenSpecDir, `${spec.id}.test.json`);
    await writeJsonFile(targetPath, spec);
    writtenFiles.push(targetPath);
  }

  return writtenFiles;
}

export async function replaceAllTestSpecs(paths: AppPaths, specs: TestSpec[]): Promise<string[]> {
  await fs.emptyDir(paths.testgenSpecDir);
  return writeTestSpecs(paths, specs);
}
