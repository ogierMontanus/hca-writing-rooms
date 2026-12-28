import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  workers: 3,
  timeout: 40_000,
  use: { channel: "msedge", baseURL: "http://localhost:4173", viewport: { width: 1360, height: 860 } },
  webServer: { command: "npm run preview -- --port 4173 --strictPort", url: "http://localhost:4173", reuseExistingServer: false },
});
