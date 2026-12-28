import { loadLocalEnv, requireEnv } from "./load-local-env.mjs";

loadLocalEnv();

const APP = process.env.FOODER_APP_URL ?? "https://fooder-livid.vercel.app";
const API = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const SERVICE = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const EMPTY = "ยังไม่มี Menu Listing";
const FORM_LINK = "ไปที่ฟอร์ม";

async function rest(path, { method = "GET", body, prefer } = {}) {
  const headers = {
    apikey: SERVICE,
    Authorization: `Bearer ${SERVICE}`,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${method} ${path} -> ${response.status} ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

async function page(path) {
  const response = await fetch(`${APP}${path}`);
  const html = await response.text();
  return { status: response.status, html };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function approvedCount() {
  const rows = await rest(
    "/rest/v1/submissions?status=eq.approved&select=id",
  );
  return rows.length;
}

async function clearApproved() {
  const rows = await rest(
    "/rest/v1/submissions?status=eq.approved&select=id,shop_id",
  );
  for (const row of rows) {
    await rest(`/rest/v1/submissions?id=eq.${row.id}`, { method: "DELETE" });
  }
}

console.log(`empty-deck seam target: ${APP}`);
console.log(`empty-deck catalog: ${new URL(API).origin}`);

const home = await page("/");
assert(home.status === 200, `GET / expected 200, got ${home.status}`);
assert(home.html.includes('lang="th"'), "first HTML missing lang=th");
assert(!home.html.includes("LOADING"), "first HTML painted LOADING");
assert(home.html.includes(EMPTY), "empty catalog copy missing on /");
assert(home.html.includes('href="/form"'), "form link missing on /");
assert(home.html.includes(FORM_LINK), "form link copy missing on /");

const form = await page("/form");
assert(form.status === 200, `GET /form expected 200, got ${form.status}`);
assert(form.html.includes('lang="th"'), "/form missing lang=th");

await clearApproved();
assert((await approvedCount()) === 0, "catalog was not empty before insert");

const shops = await rest("/rest/v1/shops", {
  method: "POST",
  prefer: "return=representation",
  body: {
    name: "ร้านทดสอบเด็คว่าง",
    kind: "storefront",
    source: "contributor",
    searchable: false,
  },
});
const shopId = shops[0].id;

const inserted = await rest("/rest/v1/submissions", {
  method: "POST",
  prefer: "return=representation",
  body: {
    shop_id: shopId,
    dish_name: "ข้าวผัดทดสอบ",
    photo_path: "seam/empty-deck.jpg",
    status: "approved",
  },
});
const submissionId = inserted[0].id;

try {
  const filled = await page("/");
  assert(filled.status === 200, "GET / after insert expected 200");
  assert(
    !filled.html.includes(EMPTY),
    "empty copy still present after approved Submission",
  );
} finally {
  await rest(`/rest/v1/submissions?id=eq.${submissionId}`, { method: "DELETE" });
  await rest(`/rest/v1/shops?id=eq.${shopId}`, { method: "DELETE" });
}

const restored = await page("/");
assert(restored.status === 200, "GET / after delete expected 200");
assert(
  restored.html.includes(EMPTY),
  "empty copy did not return after Submission removal",
);

console.log("empty-deck seam: pass");
