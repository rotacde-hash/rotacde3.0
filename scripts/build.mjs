import esbuild from "esbuild";

async function build() {
  // 1. Bundle browser Neon SDK (@neon/auth + Neon Lakebase Postgres API client)
  await esbuild.build({
    entryPoints: ["src/client/neon-client.ts"],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2020"],
    minify: true,
    sourcemap: true,
    outfile: "assets/neon-client.js",
  });
  console.log("Built browser bundle: assets/neon-client.js");

  // 2. Bundle Node production server (Hono + pg + Neon Auth proxy/JWKS verifier)
  await esbuild.build({
    entryPoints: ["src/server.ts"],
    bundle: true,
    format: "esm",
    platform: "node",
    target: ["node20"],
    packages: "external",
    sourcemap: true,
    outfile: "dist/server.mjs",
  });
  console.log("Built server bundle: dist/server.mjs");
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
