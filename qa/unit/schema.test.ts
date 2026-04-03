import { describe, expect, it } from "vitest";

import { testSpecSchema } from "../../src/tests/schema.js";
import { createSampleSpec } from "../fixtures/sampleSpec.js";

describe("testSpecSchema", () => {
  it("accepts valid structured test specs", () => {
    expect(testSpecSchema.parse(createSampleSpec()).id).toBe("home-nav");
  });

  it("rejects unsupported actions", () => {
    const invalid = {
      ...createSampleSpec(),
      actions: [
        {
          id: "run-js",
          type: "evaluate",
        },
      ],
    };

    expect(() => testSpecSchema.parse(invalid)).toThrow();
  });
});
