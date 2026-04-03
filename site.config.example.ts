import type { SiteConfig } from "./src/config/types.js";

const siteConfig: SiteConfig = {
  baseUrl: "https://example.com",
  sitemapPaths: ["/sitemap.xml"],
  login: {
    loginUrl: "/login",
    emailSelector: 'input[name="email"]',
    passwordSelector: 'input[name="password"]',
    submitSelector: 'button[type="submit"]',
    successUrlPattern: "/account",
    cookieConsentSelector: 'button[data-testid="accept-cookies"]',
  },
  crawl: {
    includePaths: ["/", "/products", "/account"],
  },
};

export default siteConfig;
