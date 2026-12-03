import { createInternalNeonAuth } from "@neon/auth";

declare const __NEON_AUTH_URL__: string;
declare const __NEON_DATA_API_URL__: string;

const isLocalDevServer =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

const authBaseUrl = isLocalDevServer
  ? `${window.location.origin}/api/auth`
  : __NEON_AUTH_URL__;

const internalAuth = createInternalNeonAuth(authBaseUrl, {
  allowAnonymous: true,
});
const neonAuth = internalAuth.adapter;

interface QueryResult<T = unknown> {
  data: T | null;
  error: { message: string } | null;
}

const DEFAULT_CONFLICTS: Record<string, string> = {
  viagens: "id",
  parceiros: "id",
  cupons: "id",
  despesas: "id",
  pricing_routes: "id",
  shopping_categories: "slug",
  shopping_stores: "slug",
  shopping_store_categories: "store_id,category_id",
};

const PUBLIC_PARCEIROS_COLS =
  'id,nome,slug,whatsapp,email,desconto,obs,cliques,cupom,"criadoEm",created_at';

function hasActiveLocalAdminSession(): boolean {
  try {
    const raw = localStorage.getItem("rota_admin_session");
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { expireAt?: number };
    return Boolean(parsed?.expireAt && Date.now() < parsed.expireAt);
  } catch {
    return false;
  }
}

let pendingDefaultSignIn: Promise<boolean> | null = null;

async function neonSignInDefaultAdmin(): Promise<boolean> {
  if (pendingDefaultSignIn) return pendingDefaultSignIn;
  pendingDefaultSignIn = (async () => {
    try {
      const res = await neonAuth.signIn.email({
        email: "rotacde@gmail.com",
        password: "@rota123",
      });
      return Boolean(res?.data?.user);
    } catch {
      return false;
    } finally {
      pendingDefaultSignIn = null;
    }
  })();
  return pendingDefaultSignIn;
}

async function resolveDataApiBearer(): Promise<{ token: string | null; isAuthenticated: boolean }> {
  let isAuthenticated = false;
  try {
    const sess = await neonAuth.getSession();
    isAuthenticated = Boolean(sess?.data?.user);
  } catch {
    isAuthenticated = false;
  }

  // Transparent background Neon Auth sign-in when password-only admin session is active
  if (!isAuthenticated && hasActiveLocalAdminSession()) {
    isAuthenticated = await neonSignInDefaultAdmin();
  }

  try {
    const token = await internalAuth.getJWTToken();
    if (token) return { token, isAuthenticated };
  } catch {
    // Fallback direct fetch if needed
  }

  try {
    const anonRes = await fetch(`${authBaseUrl}/token/anonymous`, {
      credentials: "include",
    });
    if (anonRes.ok) {
      const anonJson = (await anonRes.json()) as { token?: string };
      if (anonJson.token) return { token: anonJson.token, isAuthenticated: false };
    }
  } catch {
    // Ignore
  }
  return { token: null, isAuthenticated };
}

class NeonTableQuery {
  private table: string;
  private filters: Array<{ col: string; val: string }> = [];
  private selectCols = "*";
  private orderExpr: string | null = null;
  private singleMode: "none" | "single" | "maybeSingle" = "none";
  private action: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private payload: unknown = null;
  private onConflict: string | null = null;

  constructor(table: string) {
    this.table = table;
  }

  select(columns = "*") {
    this.selectCols = columns;
    if (this.action === "select") {
      this.action = "select";
    }
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ col, val: String(val) });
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

  private async executeLocalApi(): Promise<QueryResult> {
    const params = new URLSearchParams();
    for (const f of this.filters) params.set(`eq_${f.col}`, f.val);
    if (this.orderExpr) params.set("order", this.orderExpr);
    if (this.onConflict) params.set("onConflict", this.onConflict);

    const qs = params.toString();
    const url = `/api/db/${encodeURIComponent(this.table)}${qs ? `?${qs}` : ""}`;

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
        const idFilter = this.filters.find((f) => f.col === "id")?.val;
        const slugFilter = this.filters.find((f) => f.col === "slug")?.val;
        const res = await fetch("/api/partner/click", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ id: idFilter, slug: slugFilter }),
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

    const headers: Record<string, string> = { Accept: "application/json" };
    if (method !== "GET" && method !== "DELETE") {
      headers["Content-Type"] = "application/json";
    }
    if (hasActiveLocalAdminSession()) {
      const { token } = await resolveDataApiBearer();
      if (token) headers["Authorization"] = `Bearer ${token}`;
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

  private async executeNeonDataApi(): Promise<QueryResult> {
    const { token, isAuthenticated } = await resolveDataApiBearer();
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    // Special case: anonymous referral click increment uses SECURITY DEFINER RPC
    if (!isAuthenticated && this.table === "parceiros" && this.action === "update") {
      const bodyObj = this.payload as Record<string, unknown> | null;
      if (bodyObj && Object.keys(bodyObj).length === 1 && "cliques" in bodyObj) {
        const idFilter = this.filters.find((f) => f.col === "id")?.val || null;
        const slugFilter = this.filters.find((f) => f.col === "slug")?.val || null;
        const rpcRes = await fetch(`${__NEON_DATA_API_URL__}/rpc/increment_partner_click`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ p_id: idFilter, p_slug: slugFilter }),
        });
        return rpcRes.ok
          ? { data: [], error: null }
          : { data: null, error: { message: `HTTP ${rpcRes.status}` } };
      }
    }

    const params = new URLSearchParams();
    if (this.action === "select") {
      if (!isAuthenticated && this.table === "parceiros" && this.selectCols === "*") {
        params.set("select", PUBLIC_PARCEIROS_COLS);
      } else {
        params.set("select", this.selectCols);
      }
    }

    for (const f of this.filters) {
      params.set(f.col, `eq.${f.val}`);
    }

    if (this.orderExpr) {
      params.set("order", this.orderExpr);
    } else if (this.action === "select" && this.table === "pricing_routes") {
      params.set("order", "sort_order.asc");
    }

    if (this.action === "upsert") {
      const conflict = this.onConflict || DEFAULT_CONFLICTS[this.table] || "id";
      params.set("on_conflict", conflict);
    }

    const methodMap: Record<"select" | "insert" | "upsert" | "update" | "delete", string> = {
      select: "GET",
      insert: "POST",
      upsert: "POST",
      update: "PATCH",
      delete: "DELETE",
    };
    const method = methodMap[this.action];

    if (method !== "GET") {
      headers["Content-Type"] = "application/json";
      headers["Prefer"] =
        this.action === "upsert"
          ? "return=representation,resolution=merge-duplicates"
          : "return=representation";
    }

    const qs = params.toString();
    const url = `${__NEON_DATA_API_URL__}/${encodeURIComponent(this.table)}${qs ? `?${qs}` : ""}`;

    try {
      const res = await fetch(url, {
        method,
        headers,
        body: method !== "GET" && method !== "DELETE" ? JSON.stringify(this.payload) : undefined,
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        return {
          data: null,
          error: { message: errBody.message || errBody.error || `HTTP ${res.status}` },
        };
      }

      const text = await res.text();
      const parsed = text ? JSON.parse(text) : [];
      const rows = Array.isArray(parsed) ? parsed : [parsed];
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

  private execute(): Promise<QueryResult> {
    return isLocalDevServer ? this.executeLocalApi() : this.executeNeonDataApi();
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
};

declare global {
  interface Window {
    neonAuth: typeof neonAuth;
    neonDb: typeof neonDb;
    supabaseClient: typeof neonDb;
    initSupabase: () => typeof neonDb;
    isSupabaseEnabled: () => boolean;
    neonSignInDefaultAdmin: () => Promise<boolean>;
    getNeonAuthSession: () => Promise<{ user: { id: string; email: string; name?: string } | null }>;
  }
}

window.neonAuth = neonAuth;
window.neonDb = neonDb;
window.supabaseClient = neonDb;
window.initSupabase = () => neonDb;
window.isSupabaseEnabled = () => true;
window.neonSignInDefaultAdmin = neonSignInDefaultAdmin;
window.getNeonAuthSession = async () => {
  try {
    const res = await neonAuth.getSession();
    const user = res?.data?.user || null;
    return { user: user ? { id: user.id, email: user.email, name: user.name } : null };
  } catch {
    return { user: null };
  }
};
