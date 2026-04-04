import { fileURLToPath } from "node:url";

import type { CrawlGraph } from "../crawl/discoverSiteGraph.js";
import { readTextFile } from "../shared/fs.js";
import type { TestSpec } from "../tests/schema.js";

export interface BuildPromptOptions {
  mode: "generate" | "repair";
  baseUrl: string;
  crawlGraph: CrawlGraph;
  existingTests: TestSpec[];
  generationMode?: "new" | "regenerate";
  hints: string[];
  journeyPlanText?: string;
  failingTest?: TestSpec;
  failureSummary?: string;
}

let cachedGenerationPrompt: string | undefined;

export async function buildPrompt(options: BuildPromptOptions): Promise<string> {
  const requiredShape = `Return a JSON array of test spec objects with this exact top-level shape:
[
  {
    "id": "string",
    "name": "string",
    "description": "string",
    "startPath": "string",
    "requiresAuth": false,
    "authProfile": "public|customer|admin (omit or use public for public tests)",
    "priority": "low|medium|high|critical",
    "tags": ["string"],
    "actions": [
      {
        "id": "string",
        "type": "goto",
        "path": "string"
      },
      {
        "id": "string",
        "type": "click|fill|press|check|selectOption",
        "target": {
          "pageId": "string",
          "pageName": "string",
          "pagePath": "string",
          "locatorId": "string",
          "locatorName": "string",
          "locatorType": "role|label|placeholder|text|testId|css",
          "locatorValue": "string",
          "exact": false
        }
      }
    ],
    "assertions": [
      {
        "id": "string",
        "type": "assertVisible|assertText|assertUrl|assertValue|assertCount"
      }
    ],
    "metadata": {
      "promptHash": "placeholder",
      "generationTimestamp": "placeholder",
      "sourceRunId": "placeholder",
      "repairHistory": []
    }
  }
]`;

  const exampleOutput = `[
  {
    "id": "home-pricing-nav",
    "name": "Home page opens pricing",
    "description": "Navigate from the home page to the pricing page.",
    "startPath": "/",
    "requiresAuth": false,
    "authProfile": "public",
    "priority": "medium",
    "tags": ["navigation", "marketing"],
    "actions": [
      {
        "id": "goto-home",
        "type": "goto",
        "path": "/"
      },
      {
        "id": "click-pricing-link",
        "type": "click",
        "target": {
          "pageId": "home",
          "pageName": "Home",
          "pagePath": "/",
          "locatorId": "pricing-link",
          "locatorName": "Pricing",
          "locatorType": "role",
          "locatorValue": "link",
          "exact": true
        }
      }
    ],
    "assertions": [
      {
        "id": "assert-pricing-url",
        "type": "assertUrl",
        "value": "/pricing"
      }
    ],
    "metadata": {
      "promptHash": "placeholder",
      "generationTimestamp": "placeholder",
      "sourceRunId": "placeholder",
      "repairHistory": []
    }
  }
]`;

  const lines = [
    `Mode: ${options.mode}`,
    `Base URL: ${options.baseUrl}`,
    "",
    "Instructions:",
    "- Output JSON only.",
    "- Return only a JSON array. Do not return a crawl summary, prose, markdown, or explanations.",
    "- Do not emit Playwright code.",
    "- Use deterministic structured test specs.",
    "- Keep actions and assertions limited to the supported schema.",
    "- Every object in the array must include id, name, description, startPath, requiresAuth, authProfile, actions, assertions, and metadata.",
    "- Use `authProfile: \"public\"` for unauthenticated tests, otherwise use the exact auth profile name from the crawl graph.",
    "- Ensure `requiresAuth` matches `authProfile`.",
    "- Metadata placeholder values are acceptable. The local app will overwrite metadata fields after validation.",
    "",
    "Required output shape:",
    requiredShape,
    "",
    "Minimal valid example:",
    exampleOutput,
    "",
    "Existing tests:",
    JSON.stringify(options.existingTests, null, 2),
    "",
    "Crawl graph:",
    JSON.stringify(options.crawlGraph, null, 2),
  ];

  if (options.mode === "generate") {
    lines.splice(2, 0, "Generation guidance:", await loadGenerationPrompt(), "");
    lines.splice(
      4,
      0,
      `Generation selection mode: ${options.generationMode ?? "new"}`,
      "Generate tests only for the pages included in the crawl graph below.",
      "",
    );
    if (options.journeyPlanText) {
      lines.push("", "Journey plan to implement:", options.journeyPlanText);
    }
  }

  if (options.hints.length > 0) {
    lines.push("", "Hints:", ...options.hints.map((hint) => `- ${hint}`));
  }

  if (options.mode === "repair") {
    lines.push(
      "",
      "Repair target:",
      JSON.stringify(options.failingTest ?? {}, null, 2),
      "",
      "Failure summary:",
      options.failureSummary ?? "Unknown failure",
    );
  }

  return lines.join("\n");
}

async function loadGenerationPrompt(): Promise<string> {
  if (cachedGenerationPrompt !== undefined) {
    return cachedGenerationPrompt;
  }

  const filePath = fileURLToPath(new URL("./generation-prompt.md", import.meta.url));
  cachedGenerationPrompt = await readTextFile(filePath);
  return cachedGenerationPrompt;
}
