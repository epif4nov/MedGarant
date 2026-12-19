import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  outputDir: "work/browser",
  workers: 1,
  timeout: 65000,
  expect: { timeout: 6000 },
  use: {
    channel: "chrome",
    baseURL: process.env.WEB_URL || "http://127.0.0.1:8077",
    viewport: { width: 1440, height: 940 },
    actionTimeout: 7000,
    screenshot: "only-on-failure",
  },
});
