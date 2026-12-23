import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const root = resolve(__dirname, "../..");

/**
 * A throwaway in-memory Postgres with the app's real migrations and the weight
 * chart. Tests always use this one, never the DATABASE_URL in your .env.
 */
export async function startTestDatabase() {
  const db = await PGlite.create();

  const migrations = join(root, "prisma/migrations");
  const names = readdirSync(migrations, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const name of names) {
    await db.exec(readFileSync(join(migrations, name, "migration.sql"), "utf8"));
  }

  const chart = readFileSync(join(root, "prisma/seed-data/weight-chart.json"), "utf8");
  await db.query(
    `INSERT INTO "WeightChart" (id, name, "volumeRaw", grams, ounces, "gramsPerCup")
     SELECT name, name, "volumeRaw", grams, ounces, "gramsPerCup"
     FROM json_to_recordset($1::json)
       AS e(name text, "volumeRaw" text, grams float, ounces float, "gramsPerCup" float)`,
    [chart],
  );

  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 50 });
  const port = await new Promise<number>((done, fail) => {
    server.addEventListener("listening", (event) =>
      done((event as CustomEvent<{ port: number }>).detail.port),
    );
    server.start().catch(fail);
  });

  return {
    // The connections share one Postgres session, so named statements would clash.
    url: `postgresql://postgres@127.0.0.1:${port}/postgres?sslmode=disable&pgbouncer=true&connection_limit=5`,
    async stop() {
      await server.stop();
      await db.close();
    },
  };
}
