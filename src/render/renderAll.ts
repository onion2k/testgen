import path from "node:path";
import fs from "fs-extra";

import { ensureDir, writeTextFile } from "../shared/fs.js";
import type { AppPaths } from "../shared/paths.js";
import type { TestSpec } from "../tests/schema.js";
import { collectPageObjectInputs, renderPageObject } from "./renderPageObject.js";
import { renderPlaywrightTest } from "./renderPlaywrightTest.js";
import { renderAuthSetup } from "./renderAuthSetup.js";

export async function renderAllOutputs(paths: AppPaths, specs: TestSpec[]): Promise<void> {
  await fs.emptyDir(paths.siteTestSpecDir);
  await fs.emptyDir(paths.siteTestPageObjectsDir);
  await fs.emptyDir(paths.siteTestSupportDir);
  await ensureDir(paths.siteTestSpecDir);
  await ensureDir(paths.siteTestPageObjectsDir);
  await ensureDir(paths.siteTestSupportDir);
  await writeTextFile(path.join(paths.siteTestSupportDir, "auth.setup.ts"), renderAuthSetup(paths));

  const pageObjects = collectPageObjectInputs(specs);
  for (const group of pageObjects) {
    await writeTextFile(path.join(paths.siteTestPageObjectsDir, `${group.pageId}.page.ts`), renderPageObject(group));
  }

  for (const spec of specs) {
    await writeTextFile(path.join(paths.siteTestSpecDir, `${spec.id}.spec.ts`), renderPlaywrightTest(spec));
  }
}
