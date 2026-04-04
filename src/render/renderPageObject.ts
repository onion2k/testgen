import { pageClassName, toCamelCase } from "./naming.js";
import type { TargetRef, TestSpec } from "../tests/schema.js";

interface PageTargetGroup {
  pageId: string;
  pageName: string;
  pagePath?: string;
  targets: TargetRef[];
}

function locatorExpression(target: TargetRef): string {
  switch (target.locatorType) {
    case "role":
      return `this.page.getByRole(${JSON.stringify(target.locatorValue)}, ${JSON.stringify({ name: target.locatorName, exact: target.exact ?? false })})`;
    case "label":
      return `this.page.getByLabel(${JSON.stringify(target.locatorValue)}, ${JSON.stringify({ exact: target.exact ?? false })})`;
    case "placeholder":
      return `this.page.getByPlaceholder(${JSON.stringify(target.locatorValue)}, ${JSON.stringify({ exact: target.exact ?? false })})`;
    case "text":
      return `this.page.getByText(${JSON.stringify(target.locatorValue)}, ${JSON.stringify({ exact: target.exact ?? false })})`;
    case "testId":
      return `this.page.getByTestId(${JSON.stringify(target.locatorValue)})`;
    case "css":
      return `this.page.locator(${JSON.stringify(target.locatorValue)})`;
  }
}

export function collectPageObjectInputs(specs: TestSpec[]): PageTargetGroup[] {
  const groups = new Map<string, PageTargetGroup>();

  const recordTarget = (target: TargetRef) => {
    const existing = groups.get(target.pageId) ?? {
      pageId: target.pageId,
      pageName: target.pageName,
      pagePath: target.pagePath,
      targets: [],
    };

    if (!existing.targets.some((entry) => entry.locatorId === target.locatorId)) {
      existing.targets.push(target);
    }
    groups.set(target.pageId, existing);
  };

  for (const spec of specs) {
    for (const action of spec.actions) {
      if ("target" in action) {
        recordTarget(action.target);
      }
    }
    for (const assertion of spec.assertions) {
      if ("target" in assertion) {
        recordTarget(assertion.target);
      }
    }
  }

  return [...groups.values()].sort((left, right) => left.pageName.localeCompare(right.pageName));
}

export function renderPageObject(group: PageTargetGroup): string {
  const className = pageClassName(group.pageName);
  const dedupedTargets = new Map<string, TargetRef>();
  for (const target of group.targets) {
    const getterName = toCamelCase(target.locatorName);
    if (!dedupedTargets.has(getterName)) {
      dedupedTargets.set(getterName, target);
    }
  }

  const getterBlocks = [...dedupedTargets.values()]
    .sort((left, right) => left.locatorName.localeCompare(right.locatorName))
    .map((target) => {
      const getterName = toCamelCase(target.locatorName);
      return `  get ${getterName}() {\n    return ${locatorExpression(target)};\n  }`;
    })
    .join("\n\n");

  const gotoMethod = group.pagePath
    ? `\n\n  async goto() {\n    await this.page.goto(${JSON.stringify(group.pagePath)});\n  }`
    : "";

  return `import type { Page } from "@playwright/test";

export class ${className} {
  constructor(private readonly page: Page) {}
${gotoMethod ? gotoMethod : ""}

${getterBlocks}
}
`;
}
