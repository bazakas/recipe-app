import { spawn } from "node:child_process";
import { startTestDatabase } from "../db/server";

/** Serves the built site with a throwaway database. Run by playwright.config.ts. */
async function main() {
  const port = process.env.PORT ?? "3100";
  const database = await startTestDatabase();
  const site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", port], {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: database.url,
      AUTH_SECRET: "test-secret",
      // Empty rather than missing, so .env files can't fill them in.
      AUTH_URL: "",
      AUTH_GOOGLE_ID: "",
      AUTH_GOOGLE_SECRET: "",
      ANTHROPIC_API_KEY: "",
      TAVILY_API_KEY: "",
      JINA_API_KEY: "",
      BLOB_STORE_ID: "",
      BLOB_READ_WRITE_TOKEN: "",
    },
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => site.kill(signal));
  site.on("exit", async (code) => {
    await database.stop();
    process.exit(code ?? 0);
  });
}

main();
