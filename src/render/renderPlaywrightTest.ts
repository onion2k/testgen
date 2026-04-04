import { pageClassName, toCamelCase } from "./naming.js";
import { getEffectiveAuthProfile, type TargetRef, type TestAssertion, type TestSpec } from "../tests/schema.js";

function referencedPages(spec: TestSpec): Array<{ pageId: string; pageName: string }> {
  const pages = new Map<string, { pageId: string; pageName: string }>();

  const record = (target: TargetRef) => {
    pages.set(target.pageId, { pageId: target.pageId, pageName: target.pageName });
  };

  for (const action of spec.actions) {
    if ("target" in action) {
      record(action.target);
    }
  }
  for (const assertion of spec.assertions) {
    if ("target" in assertion) {
      record(assertion.target);
    }
  }

  return [...pages.values()].sort((left, right) => left.pageName.localeCompare(right.pageName));
}

function locatorReference(target: TargetRef): string {
  return `get${pageClassName(target.pageName)}().${toCamelCase(target.locatorName)}`;
}

function renderAssertion(assertion: TestAssertion): string {
  switch (assertion.type) {
    case "assertVisible":
      return `    await expect(${locatorReference(assertion.target)}).toBeVisible();`;
    case "assertText":
      return `    await expect(${locatorReference(assertion.target)}).toContainText(${JSON.stringify(assertion.value)});`;
    case "assertUrl":
      return `    await expect(page).toHaveURL(new RegExp(${JSON.stringify(assertion.value)}));`;
    case "assertValue":
      return `    await expect(${locatorReference(assertion.target)}).toHaveValue(${JSON.stringify(assertion.value)});`;
    case "assertCount":
      return `    await expect(${locatorReference(assertion.target)}).toHaveCount(${assertion.value});`;
  }
}

export function renderPlaywrightTest(spec: TestSpec): string {
  const authProfile = getEffectiveAuthProfile(spec);
  const pages = referencedPages(spec);
  const imports = pages
    .map((page) => `import { ${pageClassName(page.pageName)} } from "../page-objects/${page.pageId}.page.js";`)
    .join("\n");
  const instances = pages
    .map((page) => {
      const variableName = toCamelCase(page.pageName);
      const className = pageClassName(page.pageName);
      return `    let ${variableName}: ${className} | undefined;
    const get${className} = () => (${variableName} ??= new ${className}(page));`;
    })
    .join("\n");
  const actions = spec.actions
    .map((action) => {
      switch (action.type) {
        case "goto":
          return `    await page.goto(${JSON.stringify(action.path)});`;
        case "click":
          return `    await ${locatorReference(action.target)}.click();`;
        case "fill":
          return `    await ${locatorReference(action.target)}.fill(${JSON.stringify(action.value)});`;
        case "press":
          return `    await ${locatorReference(action.target)}.press(${JSON.stringify(action.key)});`;
        case "check":
          return `    await ${locatorReference(action.target)}.check();`;
        case "selectOption": {
          const optionValue = Array.isArray(action.value) ? JSON.stringify(action.value) : JSON.stringify(action.value);
          return `    await ${locatorReference(action.target)}.selectOption(${optionValue});`;
        }
      }
    })
    .join("\n");
  const assertions = spec.assertions.map((assertion) => renderAssertion(assertion)).join("\n");
  const authSupport = authProfile !== "public"
    ? `import { fileURLToPath } from "node:url";
import { ensureAuthState } from "../support/auth.setup.js";

const authProfile = ${JSON.stringify(authProfile)};
const storageStatePath = fileURLToPath(new URL("../../testgen-data/playwright/.auth/${authProfile}.json", import.meta.url));

test.beforeAll(async () => {
  await ensureAuthState(authProfile);
});

test.use({ storageState: storageStatePath });

`
    : "";

  return `import { expect, test } from "@playwright/test";
${imports ? `${imports}\n` : ""}
${authSupport}test.describe(${JSON.stringify(authProfile === "public" ? "public tests" : `${authProfile} authenticated tests`)}, () => {
  test(${JSON.stringify(spec.name)}, async ({ page }) => {
${instances ? `${instances}\n` : ""}${actions}
${assertions ? `${assertions}\n` : ""}  });
});
`;
}
