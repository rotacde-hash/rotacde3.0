import { Pool, Client } from "pg";
import { env } from "./env";

// Pooled connection (-pooler) for application traffic, per neon-postgres best practices
export const pool = new Pool({
  connectionString: env.postgres.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
});

// Direct (non-pooled) connection strictly for schema migrations & bulk imports
export function createDirectClient(): Client {
  return new Client({
    connectionString: env.postgres.databaseUrlUnpooled,
  });
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; serverTime?: string; error?: string }> {
  try {
    const res = await pool.query<{ now: string }>("SELECT NOW()::text AS now");
    return { ok: true, serverTime: res.rows[0]?.now };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
