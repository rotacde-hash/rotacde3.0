import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { parseEnv } from "@neon/env";
import neonConfig from "../neon";

const rootDir = process.cwd();
const envFile = fs.existsSync(path.join(rootDir, ".env"))
  ? path.join(rootDir, ".env")
  : path.join(rootDir, ".env.local");

if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile });
}

export const env = parseEnv(neonConfig, [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "NEON_AUTH_BASE_URL",
  "NEON_AUTH_JWKS_URL",
]);

export const PORT = Number(process.env.PORT || 8085);
