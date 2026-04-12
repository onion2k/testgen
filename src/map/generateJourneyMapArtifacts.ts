import path from "node:path";

import { writeJsonFile, writeTextFile } from "../shared/fs.js";
import type { AppPaths } from "../shared/paths.js";
import type { CrawlGraph } from "../crawl/discoverSiteGraph.js";
import { exploreJourneyMap } from "./exploreJourneyMap.js";
import { renderJourneyMap } from "./renderJourneyMap.js";

export interface GenerateJourneyMapArtifactsOptions {
  baseUrl: string;
  crawlGraph: CrawlGraph;
  paths: AppPaths;
  runDir: string;
}

export async function generateJourneyMapArtifacts(options: GenerateJourneyMapArtifactsOptions) {
  const journeyMap = await exploreJourneyMap({
    baseUrl: options.baseUrl,
    crawlGraph: options.crawlGraph,
    paths: options.paths,
  });
  const jsonPath = path.join(options.runDir, "journey-map.json");
  const markdownPath = path.join(options.runDir, "journey-map.md");
  await writeJsonFile(jsonPath, journeyMap);
  await writeTextFile(markdownPath, renderJourneyMap(journeyMap));
  return {
    journeyMap,
    jsonPath,
    markdownPath,
  };
}
