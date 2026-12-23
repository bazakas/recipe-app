import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

const alias = { "@": resolve(__dirname, "src") };

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", environment: "node", include: ["src/**/*.test.ts"] },
      },
      {
        // Actions, routes and permissions against a real (in-memory) Postgres.
        resolve: { alias },
        test: {
          name: "db",
          environment: "node",
          include: ["tests/db/**/*.test.ts"],
          globalSetup: "tests/db/global-setup.ts",
          setupFiles: "tests/db/setup.ts",
          testTimeout: 20_000,
        },
      },
    ],
  },
});
