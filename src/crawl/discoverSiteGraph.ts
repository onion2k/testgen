import { chromium } from "@playwright/test";

import type { SiteConfig } from "../config/types.js";
import { normalizePath, shouldVisitPath, toAbsoluteUrl } from "../shared/url.js";

export interface CrawlField {
  label?: string;
  name?: string;
  type?: string;
  placeholder?: string;
}

export interface CrawlForm {
  action?: string;
  method?: string;
  fields: CrawlField[];
}

export interface CrawlPageData {
  path: string;
  title: string;
  authProfile: string;
  canonicalUrl?: string;
  headings: string[];
  buttons: string[];
  navItems: string[];
  links: string[];
  forms: CrawlForm[];
  errors: string[];
  authActive: boolean;
}

export interface CrawlGraph {
  baseUrl: string;
  authProfiles: string[];
  pages: CrawlPageData[];
  visitedAt: string;
}

export interface DiscoverSiteGraphOptions {
  baseUrl: string;
  maxPages: number;
  storageStatePath?: string;
  authProfile?: string;
  sitemapUrls?: string[];
  siteConfig?: SiteConfig;
}

export async function discoverSiteGraph(options: DiscoverSiteGraphOptions): Promise<CrawlGraph> {
  const authProfile = options.authProfile ?? "public";
  const browser = await chromium.launch();
  const context = await browser.newContext(
    options.storageStatePath ? { storageState: options.storageStatePath } : undefined,
  );
  const page = await context.newPage();

  const queue = new Set<string>([
    normalizePath(options.baseUrl, options.baseUrl),
    ...(options.siteConfig?.crawl?.includePaths ?? []),
    ...(options.sitemapUrls ?? []).map((url) => normalizePath(url, options.baseUrl)),
  ]);
  const seen = new Set<string>();
  const pages: CrawlPageData[] = [];

  try {
    for (const nextPath of queue) {
      if (pages.length >= options.maxPages) {
        break;
      }
      if (seen.has(nextPath)) {
        continue;
      }
      if (!shouldVisitPath(nextPath, options.siteConfig?.crawl?.excludePaths)) {
        seen.add(nextPath);
        continue;
      }

      seen.add(nextPath);
      const targetUrl = toAbsoluteUrl(nextPath, options.baseUrl);
      const errors: string[] = [];

      try {
        await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }

      const extracted = await page.evaluate(function extractPageData() {
        const headingElements = document.querySelectorAll("h1, h2, h3");
        const buttonElements = document.querySelectorAll("button, input[type=submit]");
        const navElements = document.querySelectorAll("nav a, [role=navigation] a");
        const linkElements = document.querySelectorAll("a[href]");
        const formElements = document.querySelectorAll("form");

        const headings: string[] = [];
        for (const element of headingElements) {
          const value = element.textContent?.trim();
          if (value) headings.push(value);
        }

        const buttons: string[] = [];
        for (const element of buttonElements) {
          const value = element.textContent?.trim();
          if (value) buttons.push(value);
        }

        const navItems: string[] = [];
        for (const element of navElements) {
          const value = element.textContent?.trim();
          if (value) navItems.push(value);
        }

        const links: string[] = [];
        for (const element of linkElements) {
          const value = (element as HTMLAnchorElement).href;
          if (value) links.push(value);
        }

        const forms: CrawlForm[] = [];
        for (const form of formElements) {
          const fieldElements = form.querySelectorAll("input, textarea, select");
          const fields: CrawlField[] = [];

          for (const field of fieldElements) {
            const htmlField = field as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
            const label = field.id
              ? document.querySelector(`label[for="${field.id}"]`)?.textContent?.trim()
              : undefined;

            fields.push({
              label,
              name: htmlField.getAttribute("name") ?? undefined,
              type: htmlField.getAttribute("type") ?? htmlField.tagName.toLowerCase(),
              placeholder: htmlField.getAttribute("placeholder") ?? undefined,
            });
          }

          forms.push({
            action: form.getAttribute("action") ?? undefined,
            method: form.getAttribute("method") ?? undefined,
            fields,
          });
        }

        return {
          title: document.title,
          canonicalUrl:
            document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? undefined,
          headings,
          buttons,
          navItems,
          links,
          forms,
        };
      });

      const normalizedLinks = extracted.links
        .filter((url) => url.startsWith("http"))
        .filter((url) => new URL(url).origin === new URL(options.baseUrl).origin)
        .map((url) => normalizePath(url, options.baseUrl));

      for (const link of normalizedLinks) {
        if (!seen.has(link) && queue.size < options.maxPages * 4) {
          queue.add(link);
        }
      }

      pages.push({
        path: nextPath,
        title: extracted.title,
        authProfile,
        canonicalUrl: extracted.canonicalUrl,
        headings: extracted.headings,
        buttons: extracted.buttons,
        navItems: extracted.navItems,
        links: normalizedLinks,
        forms: extracted.forms,
        errors,
        authActive: Boolean(options.storageStatePath),
      });
    }
  } finally {
    await browser.close();
  }

  return {
    baseUrl: options.baseUrl,
    authProfiles: [authProfile],
    pages,
    visitedAt: new Date().toISOString(),
  };
}
