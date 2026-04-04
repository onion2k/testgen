import type { SiteConfig } from "./src/config/types.js";

const siteConfig: SiteConfig = {
  baseUrl: "https://example.com",
  sitemapPaths: ["/sitemap.xml"],
  authProfiles: {
    customer: {
      emailEnvVar: "CUSTOMER_AUTH_EMAIL",
      passwordEnvVar: "CUSTOMER_AUTH_PASSWORD",
      login: {
        emailSelector: '[data-testid="login-username"]',
        passwordSelector: '[data-testid="login-password"]',
        submitSelector: 'button[type="submit"]',
        successUrlPattern: "/",
        cookieConsentSelector: 'button[data-testid="accept-cookies"]',
      },
      crawl: {
        includePaths: ["/shop", "/orders"],
      },
    },
    vip: {
      emailEnvVar: "VIP_AUTH_EMAIL",
      passwordEnvVar: "VIP_AUTH_PASSWORD",
      login: {
        emailSelector: '[data-testid="login-username"]',
        passwordSelector: '[data-testid="login-password"]',
        submitSelector: 'button[type="submit"]',
        successUrlPattern: "/",
        cookieConsentSelector: 'button[data-testid="accept-cookies"]',
      },
      crawl: {
        includePaths: ["/vip", "/orders"],
      },
    },
    admin: {
      emailEnvVar: "ADMIN_AUTH_EMAIL",
      passwordEnvVar: "ADMIN_AUTH_PASSWORD",
      login: {
        emailSelector: '[data-testid="login-username"]',
        passwordSelector: '[data-testid="login-password"]',
        submitSelector: 'button[type="submit"]',
        successUrlPattern: "/",
      },
      crawl: {
        includePaths: ["/admin"],
      },
    },
  },
  crawl: {
    includePaths: ["/"],
  },
};

export default siteConfig;
