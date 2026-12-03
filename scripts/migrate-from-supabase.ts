import { Client } from "pg";
import { createDirectClient } from "../src/db";

const DEFAULT_SUPABASE_URL = "https://dafveurgzqysybznmzqg.supabase.co";
const DEFAULT_SUPABASE_KEY = "sb_publishable_btB8gU9_GLIOKMTzOrMoJw_kBUeIQjH";

const TABLES: Array<{ name: string; conflictColumns: string[] }> = [
  { name: "viagens", conflictColumns: ["id"] },
  { name: "parceiros", conflictColumns: ["id"] },
  { name: "cupons", conflictColumns: ["id"] },
  { name: "despesas", conflictColumns: ["id"] },
  { name: "shopping_categories", conflictColumns: ["id"] },
  { name: "shopping_stores", conflictColumns: ["id"] },
  { name: "shopping_store_categories", conflictColumns: ["store_id", "category_id"] },
];

async function fetchFromSupabaseRest(url: string, key: string, table: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${url}/rest/v1/${table}?select=*`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) {
    throw new Error(`Supabase REST HTTP ${res.status} for ${table}: ${await res.text()}`);
  }
  return (await res.json()) as Record<string, unknown>[];
}

async function fetchFromSupabasePg(pgClient: Client, table: string): Promise<Record<string, unknown>[]> {
  const res = await pgClient.query(`SELECT * FROM public."${table}"`);
  return res.rows;
}

async function upsertRows(
  neonClient: Client,
  table: string,
  rows: Record<string, unknown>[],
  conflictColumns: string[]
) {
  if (rows.length === 0) return 0;

  const colRes = await neonClient.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  );
  const validCols = new Set(colRes.rows.map((r) => r.column_name));

  let imported = 0;
  for (const row of rows) {
    const entries = Object.entries(row).filter(([k, v]) => validCols.has(k) && v !== undefined);
    if (entries.length === 0) continue;

    const cols = entries.map(([k]) => `"${k}"`);
    const placeholders = entries.map((_, i) => `$${i + 1}`);
    const values = entries.map(([, v]) => (typeof v === "object" && v !== null && !(v instanceof Date) ? JSON.stringify(v) : v));
    const conflictTarget = conflictColumns.map((c) => `"${c}"`).join(", ");
    const updateCols = entries
      .map(([k]) => k)
      .filter((k) => !conflictColumns.includes(k))
      .map((k) => `"${k}" = EXCLUDED."${k}"`);

    const onConflict =
      updateCols.length > 0
        ? `ON CONFLICT (${conflictTarget}) DO UPDATE SET ${updateCols.join(", ")}`
        : `ON CONFLICT (${conflictTarget}) DO NOTHING`;

    await neonClient.query(
      `INSERT INTO public."${table}" (${cols.join(", ")}) VALUES (${placeholders.join(", ")}) ${onConflict}`,
      values
    );
    imported++;
  }
  return imported;
}

async function main() {
  const supabaseDbUrl = process.env.SUPABASE_DATABASE_URL;
  const supabaseUrl = process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_KEY || DEFAULT_SUPABASE_KEY;

  const neonClient = createDirectClient();
  await neonClient.connect();

  let sbPgClient: Client | null = null;
  if (supabaseDbUrl) {
    sbPgClient = new Client({ connectionString: supabaseDbUrl });
    await sbPgClient.connect();
    console.log("Connected to Supabase Postgres directly via SUPABASE_DATABASE_URL.");
  } else {
    console.log(`Reading existing data from Supabase REST API: ${supabaseUrl}`);
  }

  try {
    for (const t of TABLES) {
      try {
        const rows = sbPgClient
          ? await fetchFromSupabasePg(sbPgClient, t.name)
          : await fetchFromSupabaseRest(supabaseUrl, supabaseKey, t.name);
        const count = await upsertRows(neonClient, t.name, rows, t.conflictColumns);
        console.log(`Migrated ${t.name}: ${count} row(s) upserted into Neon.`);
      } catch (err) {
        console.warn(`Skipped ${t.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  } finally {
    if (sbPgClient) await sbPgClient.end();
    await neonClient.end();
  }
}

main().catch((err) => {
  console.error("Supabase migration failed:", err);
  process.exit(1);
});
