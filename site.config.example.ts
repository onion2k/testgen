import type { SiteConfig } from "./src/config/types.js";

const siteConfig: SiteConfig = {
  baseUrl: "https://example.com",
  sitemapPaths: ["/sitemap.xml"],
  authProfiles: {
    customer: {
      emailEnvVar: "CUSTOMER_AUTH_EMAIL",
      passwordEnvVar: "CUSTOMER_AUTH_PASSWORD",
      login: {
        loginUrl: "/login",
        emailSelector: 'input[name="email"]',
        passwordSelector: 'input[name="password"]',
        submitSelector: 'button[type="submit"]',
        successUrlPattern: "/account",
        cookieConsentSelector: 'button[data-testid="accept-cookies"]',
      },
      crawl: {
        includePaths: ["/account", "/orders"],
      },
    },
    admin: {
      emailEnvVar: "ADMIN_AUTH_EMAIL",
      passwordEnvVar: "ADMIN_AUTH_PASSWORD",
      login: {
        loginUrl: "/admin/login",
        emailSelector: 'input[name="email"]',
        passwordSelector: 'input[name="password"]',
        submitSelector: 'button[type="submit"]',
        successUrlPattern: "/admin",
      },
      crawl: {
        includePaths: ["/admin"],
      },
    },
  },
  crawl: {
    includePaths: ["/", "/products"],
  },
};

export default siteConfig;
