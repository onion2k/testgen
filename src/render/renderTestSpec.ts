import type { TestSpec } from "../tests/schema.js";

export function renderTestSpec(spec: TestSpec): string {
  return JSON.stringify(spec, null, 2) + "\n";
}
