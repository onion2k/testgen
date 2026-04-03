import type { CrawlGraph } from "../crawl/discoverSiteGraph.js";

export interface BuildJourneyPlanPromptOptions {
  baseUrl: string;
  crawlGraph: CrawlGraph;
  hints: string[];
}

export function buildJourneyPlanPrompt(options: BuildJourneyPlanPromptOptions): string {
  const lines = [
    `Base URL: ${options.baseUrl}`,
    "",
    "Task:",
    "Create a concise test plan for the site based on the crawl data below.",
    "Focus on end-to-end user journeys rather than isolated page checks.",
    "",
    "Requirements:",
    "- Output plain Markdown only.",
    "- Prioritize the most important user journeys through the site.",
    "- Group related journeys together when useful.",
    "- For each proposed journey, include:",
    "  - a short title",
    "  - the user goal",
    "  - the key path through the site",
    "  - the important assertions or checkpoints",
    "  - a rough priority",
    "- Prefer practical journeys that would catch meaningful regressions.",
    "- Avoid overly repetitive or trivial page-by-page checks.",
    "",
    "Crawl graph:",
    JSON.stringify(options.crawlGraph, null, 2),
  ];

  if (options.hints.length > 0) {
    lines.push("", "Additional guidance:", ...options.hints.map((hint) => `- ${hint}`));
  }

  return lines.join("\n");
}
