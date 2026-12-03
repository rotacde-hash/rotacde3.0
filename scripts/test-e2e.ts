import { createDirectClient } from "../src/db";

const BASE = `http://localhost:${process.env.PORT || 8085}`;

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

function extractCookies(res: Response, jar: Map<string, string>) {
  const getSetCookie = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const list: string[] =
    typeof getSetCookie === "function"
      ? getSetCookie.call(res.headers)
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie")!]
        : [];
  for (const sc of list) {
    const first = sc.split(";")[0];
    const eq = first.indexOf("=");
    if (eq > 0) {
      const k = first.slice(0, eq).trim();
      const v = first.slice(eq + 1).trim();
      if (v === "") jar.delete(k);
      else jar.set(k, v);
    }
  }
}

function cookieHeader(jar: Map<string, string>): string {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function run() {
  const jar = new Map<string, string>();
  const testEmail = `e2e_${Date.now()}@rotacdetransfer.test`;
  const testPassword = "NeonE2e!Password2026";
  const testTripId = `v_e2e_${Date.now()}`;

  try {
    // 1. Health check (Postgres + Neon Auth JWKS)
    const healthRes = await fetch(`${BASE}/api/health`);
    const health = (await healthRes.json()) as {
      ok: boolean;
      database: { ok: boolean; serverTime?: string };
      auth: { ok: boolean; jwksKeys?: number };
    };
    assert(healthRes.status === 200 && health.ok, `Health check failed: ${JSON.stringify(health)}`);
    console.log("1. [PASS] /api/health -> Postgres OK:", health.database.serverTime, "| Neon Auth JWKS keys:", health.auth.jwksKeys);

    // 2. Public Postgres read (pricing_routes & shopping_stores)
    const pricesRes = await fetch(`${BASE}/api/db/pricing_routes`);
    const pricesJson = (await pricesRes.json()) as { data: Array<{ id: string; price: string; price_above_3: string }> };
    assert(pricesRes.status === 200 && pricesJson.data.length === 9, `Expected 9 pricing routes, got ${pricesJson.data?.length}`);
    console.log("2. [PASS] GET /api/db/pricing_routes ->", pricesJson.data.length, "routes loaded from Neon Postgres");

    const storesRes = await fetch(`${BASE}/api/db/shopping_stores`);
    const storesJson = (await storesRes.json()) as { data: unknown[] };
    assert(storesRes.status === 200 && storesJson.data.length >= 5, "Expected seeded shopping_stores");
    console.log("3. [PASS] GET /api/db/shopping_stores ->", storesJson.data.length, "stores loaded from Neon Postgres");

    // 3. Unauthenticated access to protected endpoints MUST fail with 401
    const unauthMe = await fetch(`${BASE}/api/auth/me`);
    const unauthTrips = await fetch(`${BASE}/api/db/viagens`);
    assert(unauthMe.status === 401, `Expected 401 on /api/auth/me, got ${unauthMe.status}`);
    assert(unauthTrips.status === 401, `Expected 401 on /api/db/viagens, got ${unauthTrips.status}`);
    console.log("4. [PASS] Unauthenticated requests denied with 401 (/api/auth/me & /api/db/viagens)");

    // 4. Neon Auth Sign-Up
    const signUpRes = await fetch(`${BASE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ email: testEmail, password: testPassword, name: "Rota CDE E2E" }),
    });
    extractCookies(signUpRes, jar);
    const signUpJson = (await signUpRes.json()) as { user?: { id: string; email: string } };
    assert(signUpRes.ok && signUpJson.user?.email === testEmail, `Sign-up failed: ${signUpRes.status} ${JSON.stringify(signUpJson)}`);
    console.log("5. [PASS] Neon Auth sign-up succeeded for", signUpJson.user.email);

    // 5. Sign-Out
    const signOutRes = await fetch(`${BASE}/api/auth/sign-out`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE, Cookie: cookieHeader(jar) },
      body: "{}",
    });
    extractCookies(signOutRes, jar);
    assert(signOutRes.ok, `Sign-out failed: ${signOutRes.status}`);
    jar.clear();
    console.log("6. [PASS] Neon Auth sign-out succeeded");

    // 6. Wrong password MUST be rejected
    const badLoginRes = await fetch(`${BASE}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ email: testEmail, password: "WrongPassword999!" }),
    });
    assert(!badLoginRes.ok, `Expected wrong password rejection, got ${badLoginRes.status}`);
    console.log("7. [PASS] Wrong password rejected with HTTP", badLoginRes.status);

    // 7. Sign-In with valid credentials
    const signInRes = await fetch(`${BASE}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    extractCookies(signInRes, jar);
    const signInJson = (await signInRes.json()) as { user?: { id: string; email: string } };
    assert(signInRes.ok && signInJson.user?.email === testEmail, `Sign-in failed: ${signInRes.status} ${JSON.stringify(signInJson)}`);
    assert(jar.size > 0, "Expected session cookie after sign-in");
    console.log("8. [PASS] Neon Auth sign-in succeeded + session cookie issued");

    // 8. Verify protected /api/auth/me via session cookie
    const meCookieRes = await fetch(`${BASE}/api/auth/me`, {
      headers: { Cookie: cookieHeader(jar), Origin: BASE },
    });
    const meCookie = (await meCookieRes.json()) as { user?: { email: string; via: string } };
    assert(meCookieRes.status === 200 && meCookie.user?.email === testEmail, `Session verify failed: ${JSON.stringify(meCookie)}`);
    console.log("9. [PASS] Protected /api/auth/me verified via Neon Auth session:", meCookie.user);

    // 9. Mint JWT from Neon Auth /api/auth/token & verify via JWKS Bearer token
    const tokenRes = await fetch(`${BASE}/api/auth/token`, {
      headers: { Cookie: cookieHeader(jar), Origin: BASE },
    });
    const tokenJson = (await tokenRes.json()) as { token?: string };
    assert(tokenRes.ok && typeof tokenJson.token === "string" && tokenJson.token.length > 20, `Token mint failed: ${tokenRes.status}`);

    const meJwtRes = await fetch(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${tokenJson.token}` },
    });
    const meJwt = (await meJwtRes.json()) as { user?: { email: string; via: string } };
    assert(meJwtRes.status === 200 && meJwt.user?.via === "jwt", `JWT JWKS verify failed: ${JSON.stringify(meJwt)}`);
    console.log("10. [PASS] Neon Auth EdDSA JWT verified against NEON_AUTH_JWKS_URL:", meJwt.user);

    // 10. Authenticated Lakebase Postgres CRUD round-trip on protected `viagens` table
    const createRes = await fetch(`${BASE}/api/db/viagens?onConflict=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenJson.token}` },
      body: JSON.stringify({
        id: testTripId,
        nomeCliente: "Cliente Teste Neon E2E",
        telefone: "5545999990000",
        tipoServico: "Transfer Foz -> CDE",
        enderecoEmbarque: "Hotel Centro Foz",
        enderecoDestino: "Shopping China CDE",
        data: "2026-12-05",
        horario: "09:00",
        passageiros: 5,
        malas: 3,
        valor: 240,
        formaPagamento: "Pix",
        status: "Confirmado",
      }),
    });
    assert(createRes.ok, `Create viagem failed: ${createRes.status} ${await createRes.text()}`);

    const readRes = await fetch(`${BASE}/api/db/viagens?eq_id=${encodeURIComponent(testTripId)}`, {
      headers: { Authorization: `Bearer ${tokenJson.token}` },
    });
    const readJson = (await readRes.json()) as { data: Array<{ id: string; nomeCliente: string; valor: string }> };
    assert(readRes.ok && readJson.data[0]?.id === testTripId, "Read viagem failed");

    const patchRes = await fetch(`${BASE}/api/db/viagens?eq_id=${encodeURIComponent(testTripId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenJson.token}` },
      body: JSON.stringify({ status: "Concluído" }),
    });
    const patchJson = (await patchRes.json()) as { data: Array<{ status: string }> };
    assert(patchRes.ok && patchJson.data[0]?.status === "Concluído", "Update viagem failed");

    const delRes = await fetch(`${BASE}/api/db/viagens?eq_id=${encodeURIComponent(testTripId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenJson.token}` },
    });
    assert(delRes.ok, "Delete viagem failed");
    console.log("11. [PASS] Lakebase Postgres authenticated CRUD round-trip (CREATE -> READ -> UPDATE -> DELETE) on `viagens` succeeded!");
  } finally {
    // Clean up temporary E2E test user from neon_auth so production stays spotless
    const client = createDirectClient();
    await client.connect();
    try {
      await client.query(`DELETE FROM public.viagens WHERE id = $1`, [testTripId]);
      await client.query(`DELETE FROM neon_auth.session WHERE "userId" IN (SELECT id FROM neon_auth."user" WHERE email = $1)`, [testEmail]);
      await client.query(`DELETE FROM neon_auth.account WHERE "userId" IN (SELECT id FROM neon_auth."user" WHERE email = $1)`, [testEmail]);
      await client.query(`DELETE FROM neon_auth."user" WHERE email = $1`, [testEmail]);
      console.log("12. [CLEANUP] Removed temporary E2E test user & test row.");
    } finally {
      await client.end();
    }
  }
}

run().catch((err) => {
  console.error("E2E TEST FAILED:", err);
  process.exit(1);
});
