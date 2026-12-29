import { defineConfig, devices } from "@playwright/test";

// One server without a key and one with a key that cannot work, so both fallback paths are tested for real
export default defineConfig({
  testDir: "e2e",
  use: { channel: process.env.PW_CHANNEL, permissions: ["clipboard-read", "clipboard-write"], trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL, viewport: { width: 1360, height: 850 } } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: process.env.PW_CHANNEL } },
  ],
  webServer: [
    { command: "npx next start -p 3100", port: 3100, env: { GEMINI_API_KEY: "" }, reuseExistingServer: false },
    { command: "npx next start -p 3101", port: 3101, env: { GEMINI_API_KEY: "not-a-real-key" }, reuseExistingServer: false },
  ],
});
