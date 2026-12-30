import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadLocalEnv, requireEnv } from "./load-local-env.mjs";

loadLocalEnv();

const SERVICE = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const SECRET = process.env.SUPABASE_SECRET_KEY ?? "";
const OSM_SECRET = process.env.OSM_IMPORT_SECRET ?? "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "";

const roots = ["app", "lib", ".next/static"];
const hits = [];
const APP = process.env.FOODER_APP_URL;

function isClientFile(path, text) {
  if (path.includes(".next/static") || path.includes(".next\\static")) return true;
  return /^\s*["']use client["']/.test(text);
}

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      walk(path);
      continue;
    }
    if (!/\.(js|mjs|ts|tsx|css|html|json|map)$/.test(entry)) continue;
    const text = readFileSync(path, "utf8");
    if (text.includes(SERVICE) || (SECRET && text.includes(SECRET))) {
      hits.push(path);
    }
    if (OSM_SECRET && text.includes(OSM_SECRET)) {
      hits.push(path);
    }
    if (ADMIN_PASSWORD && text.includes(ADMIN_PASSWORD)) {
      hits.push(path);
    }
    if (
      isClientFile(path, text) &&
      (text.includes("SERVICE_ROLE") ||
        text.includes("SUPABASE_SERVICE_ROLE") ||
        text.includes("OSM_IMPORT_SECRET") ||
        text.includes("ADMIN_PASSWORD"))
    ) {
      hits.push(path);
    }
  }
}

for (const root of roots) walk(root);

if (hits.length > 0) {
  throw new Error(`service role material found in: ${hits.join(", ")}`);
}

try {
  const envLocal = readFileSync(".env.local", "utf8");
  if (/^NEXT_PUBLIC_.*SERVICE/m.test(envLocal)) {
    throw new Error("service role key is exposed as a NEXT_PUBLIC_ variable");
  }
  if (/^NEXT_PUBLIC_.*OSM_IMPORT/m.test(envLocal)) {
    throw new Error("OSM import secret is exposed as a NEXT_PUBLIC_ variable");
  }
  if (/^NEXT_PUBLIC_.*ADMIN_PASSWORD/m.test(envLocal)) {
    throw new Error("admin password is exposed as a NEXT_PUBLIC_ variable");
  }
} catch (error) {
  if (error && error.code !== "ENOENT") throw error;
}

if (APP) {
  for (const path of ["/", "/form", "/osm", "/admin"]) {
    const response = await fetch(`${APP}${path}`);
    const html = await response.text();
    if (html.includes(SERVICE) || (SECRET && html.includes(SECRET))) {
      throw new Error(`service role material found in ${APP}${path} HTML`);
    }
    if (OSM_SECRET && html.includes(OSM_SECRET)) {
      throw new Error(`OSM import secret found in ${APP}${path} HTML`);
    }
    if (ADMIN_PASSWORD && html.includes(ADMIN_PASSWORD)) {
      throw new Error(`admin password found in ${APP}${path} HTML`);
    }
    const assetUrls = [...html.matchAll(/\/_next\/static\/[^"']+/g)].map(
      (match) => match[0],
    );
    for (const asset of assetUrls) {
      const assetResponse = await fetch(`${APP}${asset}`);
      const body = await assetResponse.text();
      if (body.includes(SERVICE) || (SECRET && body.includes(SECRET))) {
        throw new Error(`service role material found in ${APP}${asset}`);
      }
      if (OSM_SECRET && body.includes(OSM_SECRET)) {
        throw new Error(`OSM import secret found in ${APP}${asset}`);
      }
      if (ADMIN_PASSWORD && body.includes(ADMIN_PASSWORD)) {
        throw new Error(`admin password found in ${APP}${asset}`);
      }
    }
  }
}

console.log("service role key absent from browser code: pass");
