export interface LoginRecipe {
  loginUrl: string;
  emailSelector: string;
  passwordSelector: string;
  submitSelector: string;
  successUrlPattern?: string;
  successSelector?: string;
  cookieConsentSelector?: string;
}

export interface CrawlHints {
  includePaths?: string[];
  excludePaths?: string[];
}

export interface SiteConfig {
  baseUrl?: string;
  sitemapPaths?: string[];
  login?: LoginRecipe;
  crawl?: CrawlHints;
}

export interface LoadedEnv {
  baseUrl: string;
  authEmail?: string;
  authPassword?: string;
  aiCommand: string;
  aiPromptPath: string;
  aiOutputPath: string;
  crawlMaxPages: number;
  authStatePath: string;
  generatedOutputRoot: string;
}

export interface CommonCliOptions {
  baseUrl?: string;
  auth?: boolean;
  maxPages?: number;
  maxTests?: number;
  generationMode?: "new" | "regenerate";
  hint?: string[];
  journeyPlanText?: string;
  page?: string[];
  test?: string;
  dryRun?: boolean;
  allowRisky?: boolean;
  siteConfig?: string;
}

export interface ArtifactRunContext {
  runId: string;
  runDir: string;
}
