import { defineConfig } from "@playwright/test";

const porta = 3100;
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${porta}`,
    launchOptions: { executablePath: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium" },
  },
  webServer: { command: `npx next dev -p ${porta}`, url: `http://localhost:${porta}/entrar`, reuseExistingServer: true, timeout: 120_000 },
});
