import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  build: { rolldownOptions: { input: ["index.html", "manuscript.html"] }, chunkSizeWarningLimit: 900 },
  test: { include: ["tests/**/*.test.ts"] },
});
