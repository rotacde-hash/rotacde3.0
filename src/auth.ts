import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Context } from "hono";
import { env } from "./env";

const JWKS = createRemoteJWKSet(new URL(env.auth.jwksUrl));
const authOrigin = new URL(env.auth.baseUrl).origin;

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  role?: string;
  via: "jwt" | "session";
}

function normalizeSetCookieForLocalHttp(cookieHeader: string, isHttps: boolean): string {
  // Remove Domain so browser binds the cookie to the app's own origin
  let rewritten = cookieHeader.replace(/;\s*Domain=[^;]+/gi, "");
  if (!isHttps) {
    // Strip Partitioned and downgrade SameSite=None to Lax for local HTTP reliability
    rewritten = rewritten
      .replace(/;\s*Partitioned/gi, "")
      .replace(/;\s*SameSite=None/gi, "; SameSite=Lax")
      .replace(/;\s*Secure/gi, "");
    // __Secure- / __Host- prefixes require Secure in browsers; normalize prefix on plain HTTP
    rewritten = rewritten.replace(/^(__Secure-|__Host-)/i, "");
  }
  return rewritten;
}

function restoreNeonCookieNames(cookieHeader: string): string {
  // When running over local HTTP, restore __Secure- prefix expected by upstream Neon Auth
  return cookieHeader
    .split(";")
    .map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return "";
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) return trimmed;
      const name = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1);
      if (
        (name.startsWith("neon-auth.") || name.startsWith("better-auth.")) &&
        !name.startsWith("__Secure-")
      ) {
        return `__Secure-${name}=${val}; ${name}=${val}`;
      }
      return trimmed;
    })
    .filter(Boolean)
    .join("; ");
}

export async function verifyBearerToken(token: string): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: authOrigin,
    });
    const id = String(payload.sub || "");
    const email = String(payload.email || "");
    if (!id) return null;
    return {
      id,
      email,
      name: typeof payload.name === "string" ? payload.name : undefined,
      role: typeof payload.role === "string" ? payload.role : undefined,
      via: "jwt",
    };
  } catch {
    return null;
  }
}

export async function getAuthenticatedUser(c: Context): Promise<AuthUser | null> {
  // 1. Check Authorization: Bearer <jwt>
  const authHeader = c.req.header("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const user = await verifyBearerToken(token);
      if (user) return user;
    }
  }

  // 2. Fallback to forwarding session cookie to Neon Auth /get-session
  const rawCookie = c.req.header("cookie");
  if (!rawCookie) return null;

  try {
    const upstreamCookie = restoreNeonCookieNames(rawCookie);
    const res = await fetch(`${env.auth.baseUrl}/get-session`, {
      method: "GET",
      headers: {
        cookie: upstreamCookie,
        origin: c.req.header("origin") || new URL(c.req.url).origin,
        accept: "application/json",
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      user?: { id?: string; email?: string; name?: string; role?: string };
      session?: { id?: string };
    } | null;
    if (data?.user?.id) {
      return {
        id: data.user.id,
        email: data.user.email || "",
        name: data.user.name,
        role: data.user.role,
        via: "session",
      };
    }
  } catch {
    return null;
  }
  return null;
}

export async function proxyToNeonAuth(c: Context): Promise<Response> {
  const reqUrl = new URL(c.req.url);
  const subpath = reqUrl.pathname.replace(/^\/api\/auth\/?/, "");
  const targetUrl = `${env.auth.baseUrl}/${subpath}${reqUrl.search}`;

  const headers = new Headers();
  const contentType = c.req.header("content-type");
  if (contentType) headers.set("content-type", contentType);
  const accept = c.req.header("accept");
  if (accept) headers.set("accept", accept);

  const rawCookie = c.req.header("cookie");
  if (rawCookie) {
    headers.set("cookie", restoreNeonCookieNames(rawCookie));
  }

  const origin = c.req.header("origin") || reqUrl.origin;
  headers.set("origin", origin);

  const method = c.req.method;
  const hasBody = method !== "GET" && method !== "HEAD";
  const body = hasBody ? await c.req.arrayBuffer() : undefined;

  const upstreamRes = await fetch(targetUrl, {
    method,
    headers,
    body,
    redirect: "manual",
  });

  const respHeaders = new Headers();
  const upstreamContentType = upstreamRes.headers.get("content-type");
  if (upstreamContentType) respHeaders.set("content-type", upstreamContentType);
  const location = upstreamRes.headers.get("location");
  if (location) respHeaders.set("location", location);
  const setAuthJwt = upstreamRes.headers.get("set-auth-jwt");
  if (setAuthJwt) respHeaders.set("set-auth-jwt", setAuthJwt);

  const isHttps = reqUrl.protocol === "https:";
  const getSetCookie = (upstreamRes.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const setCookies: string[] = typeof getSetCookie === "function"
    ? getSetCookie.call(upstreamRes.headers)
    : upstreamRes.headers.get("set-cookie")
      ? [upstreamRes.headers.get("set-cookie")!]
      : [];

  for (const sc of setCookies) {
    respHeaders.append("set-cookie", normalizeSetCookieForLocalHttp(sc, isHttps));
  }

  const respBody = await upstreamRes.arrayBuffer();
  return new Response(respBody, {
    status: upstreamRes.status,
    headers: respHeaders,
  });
}

export async function checkAuthHealth(): Promise<{ ok: boolean; jwksKeys?: number; baseUrl: string; error?: string }> {
  try {
    const res = await fetch(env.auth.jwksUrl);
    if (!res.ok) {
      return { ok: false, baseUrl: env.auth.baseUrl, error: `JWKS HTTP ${res.status}` };
    }
    const json = (await res.json()) as { keys?: unknown[] };
    return {
      ok: true,
      jwksKeys: Array.isArray(json.keys) ? json.keys.length : 0,
      baseUrl: env.auth.baseUrl,
    };
  } catch (err) {
    return {
      ok: false,
      baseUrl: env.auth.baseUrl,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
