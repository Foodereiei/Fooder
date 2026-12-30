import { loadLocalEnv, requireEnv } from "./load-local-env.mjs";

loadLocalEnv();

const PUBLIC_APP = "https://fooder-livid.vercel.app";
const APP = process.env.FOODER_APP_URL ?? PUBLIC_APP;
const API = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const ANON = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const SERVICE = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const ADMIN_PASSWORD = requireEnv("ADMIN_PASSWORD");
const STAMP = Date.now();
const SHOP_NAME = `ร้านทดสอบแอดมิน ${STAMP}`;
const DISH_APPROVE = `เมนูทดสอบอนุมัติ ${STAMP}`;
const DISH_REJECT = `เมนูทดสอบปฏิเสธ ${STAMP}`;
const DISH_HIDE = `เมนูทดสอบซ่อน ${STAMP}`;
const DISH_PENDING = `เมนูทดสอบค้าง ${STAMP}`;
const PRICE = "45";

function catalogIsLocal(url) {
  const host = new URL(url).hostname;
  return host === "localhost" || host === "127.0.0.1";
}

function appIsPublic(url) {
  return new URL(url).origin === new URL(PUBLIC_APP).origin;
}

if (appIsPublic(APP) && catalogIsLocal(API)) {
  throw new Error(
    "refusing public-URL check against a local catalog URL from .env.local",
  );
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function rest(path, { key, method = "GET", body, prefer } = {}) {
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }
  return { status: response.status, text, json };
}

function cookieFrom(response) {
  const parts =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [];
  return parts
    .map((entry) => entry.split(";")[0])
    .filter(Boolean)
    .join("; ");
}

async function page(path, cookie = "") {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${APP}${path}`, { headers, redirect: "manual" });
  const html = await response.text();
  return {
    status: response.status,
    html,
    cookie: cookieFrom(response) || cookie,
    location: response.headers.get("location") ?? "",
  };
}

function actionIdsFrom(source) {
  const ids = new Set();
  for (const match of source.matchAll(/[0-9a-f]{40,}/g)) {
    ids.add(match[0]);
  }
  return [...ids];
}

async function collectActionIds(html) {
  const ids = new Set(
    [...html.matchAll(/\$ACTION_ID_([0-9a-f]{40,})/g)].map((match) => match[1]),
  );
  if (ids.size > 0) return [...ids];

  const assets = [
    ...new Set(
      [...html.matchAll(/\/_next\/static\/[^"'\\\s]+/g)].map((match) => match[0]),
    ),
  ];
  for (const asset of assets) {
    const response = await fetch(`${APP}${asset}`);
    const body = await response.text();
    if (
      body.includes("unlockAdmin") ||
      body.includes("decideSubmission") ||
      body.includes("approvalAction") ||
      body.includes("password")
    ) {
      for (const id of actionIdsFrom(body)) ids.add(id);
    }
  }
  return [...ids];
}

async function postAction(actionId, form, cookie = "") {
  form.set(`$ACTION_ID_${actionId}`, "");
  const headers = {
    Origin: new URL(APP).origin,
  };
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${APP}/admin`, {
    method: "POST",
    headers,
    body: form,
    redirect: "manual",
  });
  const text = await response.text();
  return {
    status: response.status,
    text,
    cookie: cookieFrom(response) || cookie,
    location: response.headers.get("location") ?? "",
  };
}

async function secretsAbsent(html) {
  assert(!html.includes(SERVICE), "/admin HTML leaked SUPABASE_SERVICE_ROLE_KEY");
  assert(
    !html.includes(ADMIN_PASSWORD),
    "/admin HTML leaked ADMIN_PASSWORD",
  );
  const assets = [
    ...new Set(
      [...html.matchAll(/\/_next\/static\/[^"']+/g)].map((match) => match[0]),
    ),
  ];
  for (const asset of assets) {
    const response = await fetch(`${APP}${asset}`);
    const body = await response.text();
    assert(
      !body.includes(SERVICE),
      `${asset} leaked SUPABASE_SERVICE_ROLE_KEY`,
    );
    assert(!body.includes(ADMIN_PASSWORD), `${asset} leaked ADMIN_PASSWORD`);
  }
}

async function insertShop() {
  const created = await rest("/rest/v1/shops", {
    key: SERVICE,
    method: "POST",
    prefer: "return=representation",
    body: {
      name: SHOP_NAME,
      kind: "storefront",
      source: "contributor",
      searchable: false,
      latitude: 18.8026,
      longitude: 98.9516,
      opening_hours: "08:00-16:00",
    },
  });
  assert(
    created.status === 201 && Array.isArray(created.json) && created.json[0]?.id,
    `service shop insert failed: ${created.status} ${created.text}`,
  );
  return created.json[0];
}

async function insertSubmission(shopId, dishName, price) {
  const created = await rest("/rest/v1/submissions", {
    key: SERVICE,
    method: "POST",
    prefer: "return=representation",
    body: {
      shop_id: shopId,
      dish_name: dishName,
      photo_path: `${crypto.randomUUID()}.jpg`,
      price,
      status: "pending",
    },
  });
  assert(
    created.status === 201 &&
      Array.isArray(created.json) &&
      created.json[0]?.id,
    `service submission insert failed: ${created.status} ${created.text}`,
  );
  return created.json[0];
}

async function readSubmission(id) {
  const rows = await rest(
    `/rest/v1/submissions?id=eq.${id}&select=id,status,shop_id,dish_name`,
    { key: SERVICE },
  );
  assert(rows.status === 200, `service submission read failed: ${rows.status}`);
  assert(Array.isArray(rows.json) && rows.json.length === 1, `missing ${id}`);
  return rows.json[0];
}

async function readShop(id) {
  const rows = await rest(
    `/rest/v1/shops?id=eq.${id}&select=id,name,searchable`,
    { key: SERVICE },
  );
  assert(rows.status === 200, `service shop read failed: ${rows.status}`);
  assert(Array.isArray(rows.json) && rows.json.length === 1, `missing shop ${id}`);
  return rows.json[0];
}

async function cleanup(shopId, submissionIds) {
  for (const id of submissionIds) {
    try {
      await rest(`/rest/v1/submissions?id=eq.${id}`, {
        key: SERVICE,
        method: "DELETE",
      });
    } catch {
      // Ignore cleanup transport errors.
    }
  }
  if (shopId) {
    try {
      await rest(`/rest/v1/shops?id=eq.${shopId}`, {
        key: SERVICE,
        method: "DELETE",
      });
    } catch {
      // Ignore cleanup transport errors.
    }
  }
}

async function unlock(password) {
  const locked = await page("/admin");
  const actionIds = await collectActionIds(locked.html);
  assert(actionIds.length > 0, "could not find a Server Action id on locked /admin");
  const form = new FormData();
  form.set("password", password);
  let last = "";
  for (const actionId of actionIds) {
    const posted = await postAction(actionId, form);
    last = `${actionId} HTTP ${posted.status} ${posted.location} ${posted.text.slice(0, 160)}`;
    if (posted.cookie.includes("fooder_admin=")) {
      return posted.cookie;
    }
    const opened = await page("/admin", posted.cookie);
    if (opened.html.includes(DISH_APPROVE) || opened.html.includes("รายการรอตรวจ")) {
      return opened.cookie || posted.cookie;
    }
  }
  throw new Error(`admin unlock failed; last ${last}`);
}

async function decide(cookie, html, submissionId, action) {
  const actionIds = await collectActionIds(html);
  assert(actionIds.length > 0, "could not find a Server Action id on open /admin");
  const before = await readSubmission(submissionId);
  let last = "";
  for (const actionId of actionIds) {
    const form = new FormData();
    form.set("id", submissionId);
    form.set("approvalAction", action);
    const posted = await postAction(actionId, form, cookie);
    last = `${actionId} HTTP ${posted.status} ${posted.text.slice(0, 160)}`;
    const after = await readSubmission(submissionId);
    if (after.status !== before.status) return after;
  }
  throw new Error(`admin ${action} did not change status; last ${last}`);
}

console.log(`admin-approval seam target: ${APP}`);
console.log(`admin-approval catalog: ${new URL(API).origin}`);

let shopId = "";
const submissionIds = [];

try {
  const shop = await insertShop();
  shopId = shop.id;
  const approveRow = await insertSubmission(shopId, DISH_APPROVE, Number(PRICE));
  const rejectRow = await insertSubmission(shopId, DISH_REJECT, Number(PRICE));
  const hideRow = await insertSubmission(shopId, DISH_HIDE, Number(PRICE));
  const pendingRow = await insertSubmission(shopId, DISH_PENDING, Number(PRICE));
  submissionIds.push(approveRow.id, rejectRow.id, hideRow.id, pendingRow.id);

  const locked = await page("/admin");
  assert(locked.status === 200, `GET /admin expected 200, got ${locked.status}`);
  assert(locked.html.includes('lang="th"'), "/admin missing lang=th");
  assert(locked.html.includes("รหัสผ่าน"), "/admin missing password field");
  assert(
    !locked.html.includes(DISH_APPROVE) &&
      !locked.html.includes(DISH_REJECT) &&
      !locked.html.includes(SHOP_NAME),
    "unauthenticated GET /admin leaked pending dish or Shop names",
  );
  assert(
    !locked.html.includes(approveRow.photo_path),
    "unauthenticated GET /admin leaked a photo path",
  );
  await secretsAbsent(locked.html);

  const lockedIds = await collectActionIds(locked.html);
  assert(lockedIds.length > 0, "locked /admin missing Server Action id");
  const wrong = new FormData();
  wrong.set("password", "wrong-admin-password");
  for (const actionId of lockedIds) {
    await postAction(actionId, wrong);
  }
  const afterWrong = await page("/admin");
  assert(
    !afterWrong.html.includes(DISH_APPROVE),
    "wrong password opened the admin queue",
  );
  assert(
    (await readSubmission(approveRow.id)).status === "pending",
    "wrong password changed Submission status",
  );

  const unauthForm = new FormData();
  unauthForm.set("id", approveRow.id);
  unauthForm.set("approvalAction", "approve");
  for (const actionId of lockedIds) {
    await postAction(actionId, unauthForm);
  }
  assert(
    (await readSubmission(approveRow.id)).status === "pending",
    "unauthenticated mutation changed Submission status",
  );
  assert(
    (await readShop(shopId)).searchable === false,
    "unauthenticated mutation marked the Shop searchable",
  );

  const anonPending = await rest(
    `/rest/v1/submissions?id=eq.${approveRow.id}&select=id,status,dish_name`,
    { key: ANON },
  );
  assert(
    Array.isArray(anonPending.json) && anonPending.json.length === 0,
    `anon must not read pending Submissions, got ${anonPending.text}`,
  );
  const patch = await rest(`/rest/v1/submissions?id=eq.${approveRow.id}`, {
    key: ANON,
    method: "PATCH",
    prefer: "return=representation",
    body: { status: "approved" },
  });
  assert(
    (await readSubmission(approveRow.id)).status === "pending",
    `anon PATCH changed status; HTTP ${patch.status} body ${patch.text}`,
  );

  const cookie = await unlock(ADMIN_PASSWORD);
  const opened = await page("/admin", cookie);
  assert(opened.status === 200, `unlocked GET /admin expected 200, got ${opened.status}`);
  assert(opened.html.includes(DISH_APPROVE), "unlocked /admin missing pending dish name");
  assert(opened.html.includes(SHOP_NAME), "unlocked /admin missing Shop name");
  assert(opened.html.includes(PRICE), "unlocked /admin missing price");
  assert(
    opened.html.includes(
      `${API}/storage/v1/object/public/photos/${approveRow.photo_path}`,
    ),
    "unlocked /admin missing public photo URL",
  );
  await secretsAbsent(opened.html);

  const hidePending = new FormData();
  hidePending.set("id", pendingRow.id);
  hidePending.set("approvalAction", "hide");
  const openIds = await collectActionIds(opened.html);
  for (const actionId of openIds) {
    await postAction(actionId, hidePending, cookie);
  }
  assert(
    (await readSubmission(pendingRow.id)).status === "pending",
    "hide on a pending Submission must not jump status",
  );

  await decide(cookie, opened.html, rejectRow.id, "reject");
  assert(
    (await readSubmission(rejectRow.id)).status === "rejected",
    "reject did not set rejected",
  );
  assert(
    (await readShop(shopId)).searchable === false,
    "reject must leave searchable unchanged",
  );

  const afterReject = await page("/admin", cookie);
  await decide(cookie, afterReject.html, approveRow.id, "approve");
  assert(
    (await readSubmission(approveRow.id)).status === "approved",
    "approve did not set approved",
  );
  assert(
    (await readShop(shopId)).searchable === true,
    "approve must set Shop searchable=true",
  );

  const typeahead = await rest(
    `/rest/v1/shops?id=eq.${shopId}&searchable=eq.true&select=id,name`,
    { key: ANON },
  );
  assert(
    Array.isArray(typeahead.json) &&
      typeahead.json.length === 1 &&
      typeahead.json[0].name === SHOP_NAME,
    `approved Shop missing from typeahead query, got ${typeahead.text}`,
  );

  const anonApproved = await rest(
    `/rest/v1/submissions?id=eq.${approveRow.id}&select=id,status`,
    { key: ANON },
  );
  assert(
    Array.isArray(anonApproved.json) &&
      anonApproved.json.length === 1 &&
      anonApproved.json[0].status === "approved",
    "anon should read the approved Submission",
  );

  const afterApprove = await page("/admin", cookie);
  assert(
    afterApprove.html.includes(DISH_APPROVE),
    "approved Submission missing from /admin hide list",
  );
  await decide(cookie, afterApprove.html, hideRow.id, "approve");
  const afterHideApprove = await page("/admin", cookie);
  await decide(cookie, afterHideApprove.html, hideRow.id, "hide");
  assert(
    (await readSubmission(hideRow.id)).status === "hidden",
    "hide did not set hidden",
  );
  assert(
    (await readShop(shopId)).searchable === true,
    "hide must not flip searchable back",
  );

  const anonHidden = await rest(
    `/rest/v1/submissions?id=eq.${hideRow.id}&select=id,status`,
    { key: ANON },
  );
  assert(
    Array.isArray(anonHidden.json) && anonHidden.json.length === 0,
    `anon must not read hidden Submissions, got ${anonHidden.text}`,
  );
} finally {
  await cleanup(shopId, submissionIds);
}

console.log("admin-approval seam: pass");
