import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  outputDir: "./artifacts/playwright-output",
  timeout: 30_000,
  testMatch: ["tests/e2e/**/*.spec.ts"],
  expect: {
    timeout: 5_000,
  },
  reporter: [
    ["list"],
    ["json", { outputFile: "./artifacts/playwright-report.json" }],
  ],
  use: {
    baseURL: process.env.BASE_URL ?? "http://127.0.0.1:5175",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
});
