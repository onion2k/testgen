import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@playwright/test", () => {
  let currentPath = "/";
  const anchorFixtures: Record<string, Array<{ text: string; href: string; inNav: boolean; looksLikeCta: boolean }>> = {
    "/": [
      { text: "Pricing", href: "http://example.test/pricing", inNav: true, looksLikeCta: false },
      { text: "Explore pricing", href: "http://example.test/pricing", inNav: false, looksLikeCta: true },
      { text: "Login", href: "http://example.test/login", inNav: true, looksLikeCta: false },
    ],
    "/pricing": [
      { text: "Home", href: "http://example.test/", inNav: true, looksLikeCta: false },
      { text: "Start trial", href: "http://example.test/signup", inNav: false, looksLikeCta: true },
    ],
    "/login": [{ text: "Home", href: "http://example.test/", inNav: true, looksLikeCta: false }],
    "/account": [{ text: "Orders", href: "http://example.test/orders", inNav: true, looksLikeCta: false }],
    "/orders": [{ text: "Account", href: "http://example.test/account", inNav: true, looksLikeCta: false }],
    "/signup": [{ text: "Home", href: "http://example.test/", inNav: true, looksLikeCta: false }],
  };
  const buttonFixtures: Record<string, Array<{ text: string; inForm: boolean }>> = {
    "/": [{ text: "Search", inForm: true }],
    "/pricing": [{ text: "Talk to sales", inForm: false }],
    "/account": [{ text: "Save profile", inForm: true }],
    "/orders": [{ text: "View latest order", inForm: false }],
  };

  return {
    chromium: {
      launch: async () => ({
        newContext: async () => ({
          newPage: async () => ({
            goto: async (url: string) => {
              currentPath = new URL(url).pathname || "/";
            },
            evaluate: async () => ({
              anchors: anchorFixtures[currentPath] ?? [],
              buttons: buttonFixtures[currentPath] ?? [],
            }),
          }),
        }),
        close: async () => undefined,
      }),
    },
  };
});

import { generateJourneyMapArtifacts } from "../../src/map/generateJourneyMapArtifacts.js";
import { resolveAppPaths } from "../../src/shared/paths.js";

const tempDirs: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("map flow", () => {
  it("creates deterministic markdown and json artifacts for QA planning", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "testgen-map-"));
    tempDirs.push(tempDir);

    const env = {
      baseUrl: "http://example.test",
      authEmail: "customer@example.com",
      authPassword: "password123",
      aiCommand: "node should-not-run",
      aiPromptPath: path.join(tempDir, "artifacts/current/ai-prompt.txt"),
      aiOutputPath: path.join(tempDir, "artifacts/current/ai-output.json"),
      crawlMaxPages: 10,
      authStatePath: path.join(tempDir, "playwright/.auth/user.json"),
      generatedOutputRoot: path.join(tempDir, ".testgen/sites"),
    };
    const paths = resolveAppPaths(env, tempDir);
    const runDir = path.join(paths.artifactsDir, "map-run");

    const result = await generateJourneyMapArtifacts({
      baseUrl: env.baseUrl,
      paths,
      runDir,
      crawlGraph: {
        baseUrl: env.baseUrl,
        visitedAt: new Date().toISOString(),
        authProfiles: ["public", "customer"],
        pages: [
          {
            path: "/",
            title: "Home",
            authProfile: "public",
            headings: ["Home"],
            buttons: ["Search"],
            navItems: ["Pricing", "Login"],
            links: ["/pricing", "/login"],
            forms: [
              {
                action: "/search",
                method: "get",
                fields: [{ label: "Search", name: "q", type: "search", placeholder: "headphones" }],
              },
            ],
            errors: [],
            authActive: false,
          },
          {
            path: "/pricing",
            title: "Pricing",
            authProfile: "public",
            headings: ["Pricing"],
            buttons: ["Talk to sales"],
            navItems: ["Home"],
            links: ["/", "/signup"],
            forms: [],
            errors: [],
            authActive: false,
          },
          {
            path: "/login",
            title: "Login",
            authProfile: "public",
            headings: ["Sign in"],
            buttons: ["Sign in"],
            navItems: ["Home"],
            links: ["/"],
            forms: [
              {
                action: "/session",
                method: "post",
                fields: [
                  { label: "Email", name: "email", type: "email", placeholder: undefined },
                  { label: "Password", name: "password", type: "password", placeholder: undefined },
                ],
              },
            ],
            errors: [],
            authActive: false,
          },
          {
            path: "/signup",
            title: "Signup",
            authProfile: "public",
            headings: ["Create your account"],
            buttons: [],
            navItems: ["Home"],
            links: ["/"],
            forms: [],
            errors: [],
            authActive: false,
          },
          {
            path: "/",
            title: "Home",
            authProfile: "customer",
            headings: ["Home"],
            buttons: ["Search"],
            navItems: ["Orders"],
            links: ["/orders"],
            forms: [
              {
                action: "/search",
                method: "get",
                fields: [{ label: "Search", name: "q", type: "search", placeholder: "headphones" }],
              },
            ],
            errors: [],
            authActive: true,
          },
          {
            path: "/account",
            title: "Account",
            authProfile: "customer",
            headings: ["Account"],
            buttons: ["Save profile"],
            navItems: ["Orders"],
            links: ["/orders"],
            forms: [
              {
                action: "/account/profile",
                method: "post",
                fields: [{ label: "Display name", name: "displayName", type: "text", placeholder: undefined }],
              },
            ],
            errors: [],
            authActive: true,
          },
          {
            path: "/orders",
            title: "Orders",
            authProfile: "customer",
            headings: ["Orders"],
            buttons: ["View latest order"],
            navItems: ["Account"],
            links: ["/account"],
            forms: [],
            errors: [],
            authActive: true,
          },
        ],
      },
    });

    const markdown = await fs.readFile(result.markdownPath, "utf8");
    const json = await fs.readFile(result.jsonPath, "utf8");

    expect(markdown).toContain("# Journey Map");
    expect(markdown).toContain("Auth profile: customer");
    expect(markdown).toContain("Requires manual QA completion");
    expect(markdown).toContain("/orders");
    expect(json).toContain("\"journeys\"");
    expect(result.journeyMap.journeys.some((journey) => journey.authProfile === "customer")).toBe(true);
  });
});
