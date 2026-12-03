import fs from "node:fs";
import path from "node:path";
import { createDirectClient } from "../src/db";

async function runMigrations() {
  const client = createDirectClient();
  await client.connect();
  console.log("Connected to Lakebase Postgres on Neon (direct connection).");

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public._migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    const migrationsDir = path.join(process.cwd(), "db", "migrations");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const existing = await client.query(
        "SELECT 1 FROM public._migrations WHERE name = $1",
        [file]
      );
      if (existing.rowCount && existing.rowCount > 0) {
        console.log(`Skipping already applied migration: ${file}`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      console.log(`Applying migration: ${file}...`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO public._migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log(`Applied migration: ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM public.pricing_routes) AS pricing_routes,
        (SELECT COUNT(*)::int FROM public.cupons) AS cupons,
        (SELECT COUNT(*)::int FROM public.shopping_categories) AS shopping_categories,
        (SELECT COUNT(*)::int FROM public.shopping_stores) AS shopping_stores,
        (SELECT COUNT(*)::int FROM public.shopping_store_categories) AS shopping_store_categories,
        (SELECT COUNT(*)::int FROM public.viagens) AS viagens,
        (SELECT COUNT(*)::int FROM public.parceiros) AS parceiros,
        (SELECT COUNT(*)::int FROM public.despesas) AS despesas
    `);
    console.log("Current table row counts:", counts.rows[0]);
  } finally {
    await client.end();
  }
}

runMigrations().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
