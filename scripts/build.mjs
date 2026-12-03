import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import esbuild from "esbuild";

const rootDir = process.cwd();
const envFile = fs.existsSync(path.join(rootDir, ".env"))
  ? path.join(rootDir, ".env")
  : path.join(rootDir, ".env.local");

if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile });
}

const publicAuthUrl =
  process.env.NEON_AUTH_BASE_URL ||
  "https://ep-broad-shape-b60nj0qs.neonauth.c-2.sa-east-1.aws.neon.tech/neondb/auth";
const publicDataApiUrl =
  process.env.NEON_DATA_API_URL ||
  "https://ep-broad-shape-b60nj0qs.apirest.c-2.sa-east-1.aws.neon.tech/neondb/rest/v1";

async function build() {
  // 1. Bundle browser Neon SDK (@neon/auth + Neon Data API / local proxy client)
  await esbuild.build({
    entryPoints: ["src/client/neon-client.ts"],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2020"],
    minify: true,
    define: {
      __NEON_AUTH_URL__: JSON.stringify(publicAuthUrl),
      __NEON_DATA_API_URL__: JSON.stringify(publicDataApiUrl),
    },
    outfile: "assets/neon-client.js",
  });
  console.log("Built browser bundle: assets/neon-client.js");

  // 2. Bundle Node local/production server (Hono + pg + Neon Auth proxy/JWKS verifier)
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
