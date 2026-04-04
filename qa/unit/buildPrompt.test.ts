import { describe, expect, it } from "vitest";

import { buildPrompt } from "../../src/ai/buildPrompt.js";

describe("buildPrompt", () => {
  it("includes generation-prompt.md guidance for generate mode", async () => {
    const prompt = await buildPrompt({
      mode: "generate",
      baseUrl: "http://example.test",
      crawlGraph: {
        baseUrl: "http://example.test",
        authProfiles: ["public"],
        visitedAt: new Date().toISOString(),
        pages: [],
      },
      existingTests: [],
      hints: [],
    });

    expect(prompt).toContain("Generation guidance:");
    expect(prompt).toContain("Prefer concise, high-signal test names and descriptions.");
  });

  it("includes journey plan text in generate mode when provided", async () => {
    const prompt = await buildPrompt({
      mode: "generate",
      baseUrl: "http://example.test",
      crawlGraph: {
        baseUrl: "http://example.test",
        authProfiles: ["public"],
        visitedAt: new Date().toISOString(),
        pages: [],
      },
      existingTests: [],
      hints: [],
      journeyPlanText: "# Journey Plan\n\n- Homepage to experiments",
    });

    expect(prompt).toContain("Journey plan to implement:");
    expect(prompt).toContain("Homepage to experiments");
  });

  it("does not include generation guidance for repair mode", async () => {
    const prompt = await buildPrompt({
      mode: "repair",
      baseUrl: "http://example.test",
      crawlGraph: {
        baseUrl: "http://example.test",
        authProfiles: ["public"],
        visitedAt: new Date().toISOString(),
        pages: [],
      },
      existingTests: [],
      hints: [],
      failingTest: {
        id: "sample",
        name: "Sample",
        description: "Sample",
        startPath: "/",
        requiresAuth: false,
        authProfile: "public",
        priority: "medium",
        tags: [],
        actions: [{ id: "goto-home", type: "goto", path: "/" }],
        assertions: [],
        metadata: {
          promptHash: "x",
          generationTimestamp: new Date().toISOString(),
          sourceRunId: "run-1",
          repairHistory: [],
        },
      },
      failureSummary: "boom",
    });

    expect(prompt).not.toContain("Generation guidance:");
  });
});
