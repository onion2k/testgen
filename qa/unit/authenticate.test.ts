import { describe, expect, it } from "vitest";

import { rankAuthEntryCandidates } from "../../src/crawl/authenticate.js";

describe("rankAuthEntryCandidates", () => {
  it("keeps same-origin auth candidates, removes duplicates, and preserves score order", () => {
    const ranked = rankAuthEntryCandidates(
      [
        { href: "/signin", score: 3 },
        { href: "http://example.test/login", score: 2 },
        { href: "/signin", score: 1 },
        { href: "https://other.example/login", score: 5 },
        { href: "/account/login", score: 2 },
      ],
      "http://example.test",
      "http://example.test",
    );

    expect(ranked).toEqual([
      "http://example.test/signin",
      "http://example.test/login",
      "http://example.test/account/login",
    ]);
  });
});
