import { defineConfig } from "@playwright/test";

const porta = 3100;
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL: `http://localhost:${porta}`,
    launchOptions: { executablePath: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium" },
  },
  // banco D1 local limpo + next dev em cima dele; os testes consultam o mesmo banco.
  // (o preparo fica no comando: o webServer sobe antes do globalSetup)
  webServer: {
    command: `rm -rf .wrangler/e2e && CI=1 npx wrangler d1 migrations apply DB --local --persist-to .wrangler/e2e && D1_LOCAL=.wrangler/e2e/v3 npx next dev -p ${porta}`,
    url: `http://localhost:${porta}/entrar`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
