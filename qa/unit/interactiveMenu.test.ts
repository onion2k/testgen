import { describe, expect, it } from "vitest";

import { parseListInput } from "../../src/menu/interactive.js";

describe("interactive menu helpers", () => {
  it("parses comma-separated lists", () => {
    expect(parseListInput("a, b, , c")).toEqual(["a", "b", "c"]);
  });
});
