import fs from "node:fs";
import zlib from "node:zlib";
import readline from "node:readline";
import { createDirectClient } from "../src/db";

interface ParsedCopyBlock {
  table: string;
  columns: string[];
  rows: Array<Array<string | null>>;
}

function unescapePgCopyField(raw: string): string | null {
  if (raw === "\\N") return null;
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1];
      switch (next) {
        case "n":
          out += "\n";
          i++;
          break;
        case "r":
          out += "\r";
          i++;
          break;
        case "t":
          out += "\t";
          i++;
          break;
        case "b":
          out += "\b";
          i++;
          break;
        case "f":
          out += "\f";
          i++;
          break;
        case "v":
          out += "\v";
          i++;
          break;
        case "\\":
          out += "\\";
          i++;
          break;
        default:
          out += next;
          i++;
          break;
      }
    } else {
      out += raw[i];
    }
  }
  return out;
}

async function parseBackupFile(filePath: string): Promise<Map<string, ParsedCopyBlock>> {
  const blocks = new Map<string, ParsedCopyBlock>();
  const stream = filePath.endsWith(".gz")
    ? fs.createReadStream(filePath).pipe(zlib.createGunzip())
    : fs.createReadStream(filePath);

  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let current: ParsedCopyBlock | null = null;

  for await (const line of rl) {
    if (current) {
      if (line === "\\.") {
        blocks.set(current.table, current);
        current = null;
      } else {
        const fields = line.split("\t").map(unescapePgCopyField);
        current.rows.push(fields);
      }
      continue;
    }

    const m = line.match(/^COPY public\.([^\s(]+)\s*\(([^)]+)\)\s+FROM stdin;/);
    if (m) {
      const table = m[1].replace(/^"|"$/g, "");
      const columns = m[2]
        .split(",")
        .map((c) => c.trim().replace(/^"|"$/g, ""));
      current = { table, columns, rows: [] };
    }
  }

  return blocks;
}

async function main() {
  const backupPath = process.argv[2];
  if (!backupPath || !fs.existsSync(backupPath)) {
    console.error("Usage: tsx scripts/import-supabase-backup.ts <path-to-backup.gz>");
    process.exit(1);
  }

  console.log(`Parsing Supabase backup: ${backupPath}`);
  const blocks = await parseBackupFile(backupPath);
  for (const [table, block] of blocks.entries()) {
    console.log(`  Found public.${table}: ${block.rows.length} row(s)`);
  }

  const client = createDirectClient();
  await client.connect();
  console.log("Connected to Lakebase Postgres on Neon (direct connection).");

  const importOrder: Array<{
    table: string;
    replaceSeeded?: boolean;
    conflictCols: string[];
  }> = [
    { table: "shopping_categories", replaceSeeded: true, conflictCols: ["id"] },
    { table: "shopping_stores", replaceSeeded: true, conflictCols: ["id"] },
    { table: "shopping_store_categories", replaceSeeded: true, conflictCols: ["store_id", "category_id"] },
    { table: "parceiros", conflictCols: ["id"] },
    { table: "cupons", conflictCols: ["codigo"] },
    { table: "despesas", conflictCols: ["id"] },
    { table: "viagens", conflictCols: ["id"] },
  ];

  try {
    await client.query("BEGIN");

    // Clear placeholder seeded shopping rows first so original Supabase UUIDs & relations import cleanly
    if (blocks.has("shopping_categories") && blocks.has("shopping_stores")) {
      await client.query("DELETE FROM public.shopping_store_categories");
      await client.query("DELETE FROM public.shopping_stores");
      await client.query("DELETE FROM public.shopping_categories");
    }

    for (const item of importOrder) {
      const block = blocks.get(item.table);
      if (!block || block.rows.length === 0) {
        console.log(`Skipping ${item.table} (no rows in backup).`);
        continue;
      }

      const colSql = block.columns.map((c) => `"${c}"`).join(", ");
      const placeholders = block.columns.map((_, idx) => `$${idx + 1}`).join(", ");
      const conflictTarget = item.conflictCols.map((c) => `"${c}"`).join(", ");
      const updateCols = block.columns
        .filter((c) => !item.conflictCols.includes(c))
        .map((c) => `"${c}" = EXCLUDED."${c}"`);

      const onConflict =
        updateCols.length > 0
          ? `ON CONFLICT (${conflictTarget}) DO UPDATE SET ${updateCols.join(", ")}`
          : `ON CONFLICT (${conflictTarget}) DO NOTHING`;

      const sql = `INSERT INTO public."${item.table}" (${colSql}) VALUES (${placeholders}) ${onConflict}`;

      let inserted = 0;
      for (const row of block.rows) {
        await client.query(sql, row);
        inserted++;
      }
      console.log(`Imported public.${item.table}: ${inserted} row(s).`);
    }

    await client.query("COMMIT");
    console.log("Transaction committed successfully!");

    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM public.viagens) AS viagens,
        (SELECT COUNT(*)::int FROM public.despesas) AS despesas,
        (SELECT COUNT(*)::int FROM public.parceiros) AS parceiros,
        (SELECT COUNT(*)::int FROM public.cupons) AS cupons,
        (SELECT COUNT(*)::int FROM public.shopping_categories) AS shopping_categories,
        (SELECT COUNT(*)::int FROM public.shopping_stores) AS shopping_stores,
        (SELECT COUNT(*)::int FROM public.shopping_store_categories) AS shopping_store_categories,
        (SELECT COUNT(*)::int FROM public.pricing_routes) AS pricing_routes
    `);
    console.log("Final Neon Lakebase Postgres row counts:", counts.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Backup import failed:", err);
  process.exit(1);
});
