import { createAuthClient } from "@neon/auth";

const authProxyUrl = `${window.location.origin}/api/auth`;
const neonAuth = createAuthClient(authProxyUrl);

interface QueryResult<T = unknown> {
  data: T | null;
  error: { message: string } | null;
}

class NeonTableQuery {
  private table: string;
  private filters: Record<string, string> = {};
  private orderExpr: string | null = null;
  private singleMode: "none" | "single" | "maybeSingle" = "none";
  private action: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private payload: unknown = null;
  private onConflict: string | null = null;

  constructor(table: string) {
    this.table = table;
  }

  select(_columns = "*") {
    if (this.action === "select") {
      this.action = "select";
    }
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters[`eq_${col}`] = String(val);
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    const dir = opts && opts.ascending === false ? "desc" : "asc";
    this.orderExpr = `${col}.${dir}`;
    return this;
  }

  single() {
    this.singleMode = "single";
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybeSingle";
    return this;
  }

  insert(rows: unknown) {
    this.action = "insert";
    this.payload = rows;
    return this;
  }

  upsert(rows: unknown, opts?: { onConflict?: string }) {
    this.action = "upsert";
    this.payload = rows;
    this.onConflict = opts?.onConflict || null;
    return this;
  }

  update(values: unknown) {
    this.action = "update";
    this.payload = values;
    return this;
  }

  delete() {
    this.action = "delete";
    return this;
  }

  private async execute(): Promise<QueryResult> {
    const params = new URLSearchParams(this.filters);
    if (this.orderExpr) params.set("order", this.orderExpr);
    if (this.onConflict) params.set("onConflict", this.onConflict);

    const qs = params.toString();
    const url = `/api/db/${encodeURIComponent(this.table)}${qs ? `?${qs}` : ""}`;

    // Handle public partner registration & click increment when not signed in as admin
    if (this.table === "parceiros" && (this.action === "upsert" || this.action === "insert")) {
      const session = await neonAuth.getSession().catch(() => ({ data: null }));
      if (!session?.data?.user) {
        const res = await fetch("/api/partner/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(this.payload),
        });
        const json = await res.json().catch(() => ({}));
        return res.ok
          ? { data: [json.data], error: null }
          : { data: null, error: { message: json.error || `HTTP ${res.status}` } };
      }
    }

    if (this.table === "parceiros" && this.action === "update") {
      const bodyObj = this.payload as Record<string, unknown> | null;
      if (bodyObj && Object.keys(bodyObj).length === 1 && "cliques" in bodyObj) {
        const res = await fetch("/api/partner/click", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            id: this.filters["eq_id"],
            slug: this.filters["eq_slug"],
          }),
        });
        return res.ok
          ? { data: [], error: null }
          : { data: null, error: { message: `HTTP ${res.status}` } };
      }
    }

    const methodMap: Record<"select" | "insert" | "upsert" | "update" | "delete", string> = {
      select: "GET",
      insert: "POST",
      upsert: "POST",
      update: "PATCH",
      delete: "DELETE",
    };
    const method = methodMap[this.action];

    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (method !== "GET" && method !== "DELETE") {
      headers["Content-Type"] = "application/json";
    }

    try {
      const res = await fetch(url, {
        method,
        headers,
        credentials: "include",
        body: method !== "GET" && method !== "DELETE" ? JSON.stringify(this.payload) : undefined,
      });

      const json = (await res.json().catch(() => ({}))) as {
        data?: unknown[];
        error?: { message?: string } | string | null;
      };

      if (!res.ok || json.error) {
        const msg =
          typeof json.error === "string"
            ? json.error
            : json.error?.message || `HTTP ${res.status}`;
        return { data: null, error: { message: msg } };
      }

      const rows = Array.isArray(json.data) ? json.data : [];
      if (this.singleMode === "single" || this.singleMode === "maybeSingle") {
        return { data: rows[0] ?? null, error: null };
      }
      return { data: rows, error: null };
    } catch (err) {
      return {
        data: null,
        error: { message: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

const neonDb = {
  from(table: string) {
    return new NeonTableQuery(table);
  },
  async checkHealth() {
    const res = await fetch("/api/health", { credentials: "include" });
    return res.json();
  },
};

declare global {
  interface Window {
    neonAuth: typeof neonAuth;
    neonDb: typeof neonDb;
    supabaseClient: typeof neonDb;
    initSupabase: () => typeof neonDb;
    isSupabaseEnabled: () => boolean;
    getNeonAuthSession: () => Promise<{ user: { id: string; email: string; name?: string } | null }>;
  }
}

window.neonAuth = neonAuth;
window.neonDb = neonDb;
// Backwards-compatible drop-in alias so every existing admin & public script uses Neon Lakebase Postgres seamlessly
window.supabaseClient = neonDb;
window.initSupabase = () => neonDb;
window.isSupabaseEnabled = () => true;
window.getNeonAuthSession = async () => {
  try {
    const res = await neonAuth.getSession();
    const user = res?.data?.user || null;
    return { user: user ? { id: user.id, email: user.email, name: user.name } : null };
  } catch {
    return { user: null };
  }
};
