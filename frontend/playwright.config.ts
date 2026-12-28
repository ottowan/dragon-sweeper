import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  use: {
    headless: true,
    channel: process.platform === "win32" ? "chrome" : undefined,
  },
});
