export interface LoginRecipe {
  loginUrl?: string;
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

export interface AuthProfileConfig {
  login?: LoginRecipe;
  emailEnvVar?: string;
  passwordEnvVar?: string;
  crawl?: CrawlHints;
}

export interface SiteConfig {
  baseUrl?: string;
  sitemapPaths?: string[];
  login?: LoginRecipe;
  authProfiles?: Record<string, AuthProfileConfig>;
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
  authProfile?: string[];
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
