import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/** Browser tests of the built site. `npm run test:e2e` builds it first. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 2,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: "phone.spec.ts" },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: "phone.spec.ts" },
  ],
  webServer: {
    command: "npx tsx tests/e2e/server.ts",
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/login`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
