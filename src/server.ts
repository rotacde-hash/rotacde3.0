import fs from "node:fs";
import path from "node:path";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { env, PORT } from "./env";
import { pool, checkDatabaseHealth } from "./db";
import { checkAuthHealth, getAuthenticatedUser, proxyToNeonAuth } from "./auth";

interface TablePolicy {
  columns: string[];
  publicRead: boolean;
  publicWrite?: boolean;
  hiddenPublicColumns?: string[];
  defaultConflict: string[];
}

const TABLE_POLICIES: Record<string, TablePolicy> = {
  viagens: {
    columns: [
      "id",
      "googleEventId",
      "nomeCliente",
      "telefone",
      "emailCliente",
      "tipoServico",
      "enderecoEmbarque",
      "enderecoDestino",
      "data",
      "horario",
      "passageiros",
      "malas",
      "valor",
      "formaPagamento",
      "status",
      "observacoes",
      "parceiroSlug",
      "comissaoValor",
      "comissaoStatus",
      "createdAt",
      "updatedAt",
    ],
    publicRead: false,
    defaultConflict: ["id"],
  },
  parceiros: {
    columns: [
      "id",
      "nome",
      "slug",
      "whatsapp",
      "email",
      "desconto",
      "senha",
      "obs",
      "cliques",
      "cupom",
      "criadoEm",
      "created_at",
    ],
    publicRead: true,
    hiddenPublicColumns: ["senha"],
    defaultConflict: ["id"],
  },
  cupons: {
    columns: ["id", "codigo", "tipo", "valor", "parceiro_slug", "ativo", "criadoEm"],
    publicRead: true,
    defaultConflict: ["id"],
  },
  despesas: {
    columns: [
      "id",
      "tipo",
      "data",
      "valor",
      "descricao",
      "forma_pagamento",
      "quilometragem",
      "litros",
      "observacao",
      "criadoEm",
    ],
    publicRead: false,
    defaultConflict: ["id"],
  },
  pricing_routes: {
    columns: [
      "id",
      "name",
      "description",
      "price",
      "price_above_3",
      "currency",
      "sort_order",
      "updated_at",
    ],
    publicRead: true,
    defaultConflict: ["id"],
  },
  shopping_categories: {
    columns: ["id", "name", "slug", "description", "icon", "active", "created_at", "updated_at"],
    publicRead: true,
    defaultConflict: ["slug"],
  },
  shopping_stores: {
    columns: [
      "id",
      "name",
      "slug",
      "short_description",
      "description",
      "address",
      "city",
      "neighborhood",
      "latitude",
      "longitude",
      "phone",
      "whatsapp",
      "website",
      "instagram",
      "opening_hours",
      "image_url",
      "gallery",
      "active",
      "featured",
      "created_at",
      "updated_at",
    ],
    publicRead: true,
    defaultConflict: ["slug"],
  },
  shopping_store_categories: {
    columns: ["store_id", "category_id"],
    publicRead: true,
    defaultConflict: ["store_id", "category_id"],
  },
};

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
};

const BLOCKED_PREFIXES = [
  "/.env",
  "/.git",
  "/.neon",
  "/.wrangler",
  "/node_modules",
  "/src",
  "/scripts",
  "/db",
  "/dist",
  "/neon.ts",
  "/package.json",
  "/package-lock.json",
  "/tsconfig.json",
  "/wrangler.jsonc",
  "/schema_guia_compras.sql",
];

const app = new Hono();

// Health endpoint verifying both Lakebase Postgres and Neon Auth
app.get("/api/health", async (c) => {
  const [dbHealth, authHealth] = await Promise.all([
    checkDatabaseHealth(),
    checkAuthHealth(),
  ]);
  const ok = dbHealth.ok && authHealth.ok;
  return c.json(
    {
      ok,
      database: dbHealth,
      auth: authHealth,
    },
    ok ? 200 : 503
  );
});

app.get("/api/config", (c) => {
  return c.json({
    provider: "neon",
    authProxyPath: "/api/auth",
    authBaseUrl: env.auth.baseUrl,
  });
});

// Protected identity endpoint verifying Neon Auth session or Bearer JWT
app.get("/api/auth/me", async (c) => {
  const user = await getAuthenticatedUser(c);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return c.json({ user });
});

// Same-origin proxy for all Neon Auth routes (/sign-up/email, /sign-in/email, /get-session, /sign-out, /token, etc.)
app.all("/api/auth/*", (c) => proxyToNeonAuth(c));

// Public partner login verification (legacy partner portal using slug + password)
app.post("/api/partner/login", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { slug?: string; senha?: string };
  const slug = String(body.slug || "").trim().toLowerCase();
  const senha = String(body.senha || "").trim();
  if (!slug || !senha) {
    return c.json({ error: "Informe o código e a senha." }, 400);
  }
  const res = await pool.query(
    `SELECT id, nome, slug, whatsapp, email, desconto, obs, cliques, cupom, "criadoEm", created_at
     FROM public.parceiros
     WHERE LOWER(slug) = $1 AND senha = $2
     LIMIT 1`,
    [slug, senha]
  );
  if (res.rows.length === 0) {
    return c.json({ error: "Credenciais de parceiro inválidas." }, 401);
  }
  return c.json({ data: res.rows[0] });
});

// Public partner click counter & self-registration from parceiros.html
app.post("/api/partner/register", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(body.id || `p_${Date.now()}`);
  const nome = String(body.nome || "").trim();
  const slug = String(body.slug || "").trim().toLowerCase();
  if (!nome || !slug) {
    return c.json({ error: "Nome e slug são obrigatórios." }, 400);
  }
  const res = await pool.query(
    `INSERT INTO public.parceiros (id, nome, slug, whatsapp, email, desconto, obs, cliques)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 0)
     ON CONFLICT (slug) DO UPDATE SET
       nome = EXCLUDED.nome,
       whatsapp = EXCLUDED.whatsapp,
       email = EXCLUDED.email,
       obs = EXCLUDED.obs
     RETURNING id, nome, slug, whatsapp, email, desconto, obs, cliques, "criadoEm"`,
    [
      id,
      nome,
      slug,
      String(body.whatsapp || ""),
      String(body.email || ""),
      Number(body.desconto ?? 5),
      String(body.obs || ""),
    ]
  );
  return c.json({ data: res.rows[0] }, 201);
});

app.post("/api/partner/click", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { slug?: string; id?: string };
  if (body.id) {
    await pool.query(
      `UPDATE public.parceiros SET cliques = COALESCE(cliques, 0) + 1 WHERE id = $1`,
      [String(body.id)]
    );
    return c.json({ ok: true });
  }
  if (body.slug) {
    await pool.query(
      `UPDATE public.parceiros SET cliques = COALESCE(cliques, 0) + 1 WHERE slug = $1`,
      [String(body.slug)]
    );
    return c.json({ ok: true });
  }
  return c.json({ error: "id or slug required" }, 400);
});

function buildWhereClause(
  url: URL,
  allowedCols: Set<string>,
  startIndex = 1
): { clause: string; values: unknown[] } {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let idx = startIndex;

  for (const [key, val] of url.searchParams.entries()) {
    if (!key.startsWith("eq_")) continue;
    const col = key.slice(3);
    if (!allowedCols.has(col)) {
      throw new Error(`Invalid filter column: ${col}`);
    }
    conditions.push(`"${col}" = $${idx++}`);
    if (val === "true") values.push(true);
    else if (val === "false") values.push(false);
    else values.push(val);
  }

  return {
    clause: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
    values,
  };
}

// Generic allowlisted Lakebase Postgres CRUD endpoint
app.get("/api/db/:table", async (c) => {
  const table = c.req.param("table");
  const policy = TABLE_POLICIES[table];
  if (!policy) return c.json({ error: "Table not found" }, 404);

  const user = await getAuthenticatedUser(c);
  if (!policy.publicRead && !user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const allowedCols = new Set(policy.columns);
  const hiddenCols = new Set(!user ? policy.hiddenPublicColumns || [] : []);
  const selectCols = policy.columns.filter((col) => !hiddenCols.has(col)).map((col) => `"${col}"`);

  const url = new URL(c.req.url);
  try {
    const { clause, values } = buildWhereClause(url, allowedCols);
    let orderSql = "";
    const orderParam = url.searchParams.get("order");
    if (orderParam) {
      const [col, dir] = orderParam.split(".");
      if (allowedCols.has(col)) {
        orderSql = `ORDER BY "${col}" ${dir?.toLowerCase() === "desc" ? "DESC" : "ASC"}`;
      }
    } else if (table === "pricing_routes") {
      orderSql = `ORDER BY "sort_order" ASC`;
    }

    const res = await pool.query(
      `SELECT ${selectCols.join(", ")} FROM public."${table}" ${clause} ${orderSql}`,
      values
    );
    return c.json({ data: res.rows, error: null });
  } catch (err) {
    return c.json(
      { data: null, error: { message: err instanceof Error ? err.message : String(err) } },
      400
    );
  }
});

app.post("/api/db/:table", async (c) => {
  const table = c.req.param("table");
  const policy = TABLE_POLICIES[table];
  if (!policy) return c.json({ error: "Table not found" }, 404);

  const user = await getAuthenticatedUser(c);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const allowedCols = new Set(policy.columns);
  const url = new URL(c.req.url);
  const onConflictParam = url.searchParams.get("onConflict");
  const conflictCols = onConflictParam
    ? onConflictParam
        .split(",")
        .map((s) => s.trim())
        .filter((col) => allowedCols.has(col))
    : policy.defaultConflict;

  const rawBody = await c.req.json().catch(() => null);
  const rows: Record<string, unknown>[] = Array.isArray(rawBody)
    ? rawBody
    : rawBody && typeof rawBody === "object"
      ? [rawBody as Record<string, unknown>]
      : [];

  if (rows.length === 0) {
    return c.json({ data: [], error: null });
  }

  const results: Record<string, unknown>[] = [];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const row of rows) {
      const entries = Object.entries(row).filter(
        ([k, v]) => allowedCols.has(k) && v !== undefined
      );
      if (entries.length === 0) continue;

      const cols = entries.map(([k]) => `"${k}"`);
      const placeholders = entries.map((_, i) => `$${i + 1}`);
      const values = entries.map(([k, v]) => {
        if (k === "gallery" && typeof v === "object" && v !== null) {
          return JSON.stringify(v);
        }
        return v;
      });

      const validConflictCols = conflictCols.filter((col) =>
        entries.some(([k]) => k === col)
      );
      let conflictSql = "";
      if (validConflictCols.length > 0) {
        const target = validConflictCols.map((col) => `"${col}"`).join(", ");
        const updates = entries
          .map(([k]) => k)
          .filter((k) => !validConflictCols.includes(k))
          .map((k) => `"${k}" = EXCLUDED."${k}"`);
        conflictSql =
          updates.length > 0
            ? `ON CONFLICT (${target}) DO UPDATE SET ${updates.join(", ")}`
            : `ON CONFLICT (${target}) DO NOTHING`;
      }

      const res = await client.query(
        `INSERT INTO public."${table}" (${cols.join(", ")}) VALUES (${placeholders.join(", ")}) ${conflictSql} RETURNING *`,
        values
      );
      if (res.rows[0]) results.push(res.rows[0]);
    }
    await client.query("COMMIT");
    return c.json({ data: results, error: null });
  } catch (err) {
    await client.query("ROLLBACK");
    return c.json(
      { data: null, error: { message: err instanceof Error ? err.message : String(err) } },
      400
    );
  } finally {
    client.release();
  }
});

app.patch("/api/db/:table", async (c) => {
  const table = c.req.param("table");
  const policy = TABLE_POLICIES[table];
  if (!policy) return c.json({ error: "Table not found" }, 404);

  const user = await getAuthenticatedUser(c);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const allowedCols = new Set(policy.columns);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const entries = Object.entries(body).filter(([k, v]) => allowedCols.has(k) && v !== undefined);
  if (entries.length === 0) {
    return c.json({ data: [], error: null });
  }

  const url = new URL(c.req.url);
  try {
    const setClauses = entries.map(([k], i) => `"${k}" = $${i + 1}`);
    const values = entries.map(([, v]) => v);
    const where = buildWhereClause(url, allowedCols, entries.length + 1);
    if (!where.clause) {
      return c.json({ data: null, error: { message: "Filter required for update" } }, 400);
    }

    const res = await pool.query(
      `UPDATE public."${table}" SET ${setClauses.join(", ")} ${where.clause} RETURNING *`,
      [...values, ...where.values]
    );
    return c.json({ data: res.rows, error: null });
  } catch (err) {
    return c.json(
      { data: null, error: { message: err instanceof Error ? err.message : String(err) } },
      400
    );
  }
});

app.delete("/api/db/:table", async (c) => {
  const table = c.req.param("table");
  const policy = TABLE_POLICIES[table];
  if (!policy) return c.json({ error: "Table not found" }, 404);

  const user = await getAuthenticatedUser(c);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const allowedCols = new Set(policy.columns);
  const url = new URL(c.req.url);
  try {
    const where = buildWhereClause(url, allowedCols);
    if (!where.clause) {
      return c.json({ data: null, error: { message: "Filter required for delete" } }, 400);
    }
    const res = await pool.query(
      `DELETE FROM public."${table}" ${where.clause} RETURNING *`,
      where.values
    );
    return c.json({ data: res.rows, error: null });
  } catch (err) {
    return c.json(
      { data: null, error: { message: err instanceof Error ? err.message : String(err) } },
      400
    );
  }
});

// Static file serving for the Rota CDE Transfer site & Admin panel
const rootDir = process.cwd();
app.get("*", (c) => {
  const reqPath = decodeURIComponent(new URL(c.req.url).pathname);

  if (BLOCKED_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(prefix + "/"))) {
    return c.text("Not Found", 404);
  }

  let relativePath = reqPath.endsWith("/") ? `${reqPath}index.html` : reqPath;
  let filePath = path.resolve(rootDir, "." + relativePath);

  // Prevent path traversal outside rootDir
  if (!filePath.startsWith(rootDir)) {
    return c.text("Forbidden", 403);
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  } else if (!fs.existsSync(filePath) && !path.extname(filePath) && fs.existsSync(filePath + ".html")) {
    filePath = filePath + ".html";
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return c.text("Not Found", 404);
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const content = fs.readFileSync(filePath);
  return new Response(content, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=300",
    },
  });
});

serve(
  {
    fetch: app.fetch,
    port: PORT,
    hostname: "127.0.0.1",
  },
  (info) => {
    console.log(`Rota CDE Transfer (Neon Postgres + Neon Auth) running at http://localhost:${info.port}`);
  }
);
