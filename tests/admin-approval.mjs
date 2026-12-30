import { loadLocalEnv, requireEnv } from "./load-local-env.mjs";

loadLocalEnv();

const PUBLIC_APP = "https://fooder-livid.vercel.app";
const APP = process.env.FOODER_APP_URL ?? PUBLIC_APP;
const API = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const ANON = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const SERVICE = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const ADMIN_PASSWORD = requireEnv("ADMIN_PASSWORD");
const OSM_SECRET = process.env.OSM_IMPORT_SECRET ?? "";
const STAMP = Date.now();
const SHOP_NAME = `ร้านทดสอบแอดมิน ${STAMP}`;
const DISH_APPROVE = `เมนูทดสอบอนุมัติ ${STAMP}`;
const DISH_REJECT = `เมนูทดสอบปฏิเสธ ${STAMP}`;
const DISH_HIDE = `เมนูทดสอบซ่อน ${STAMP}`;
const DISH_PENDING = `เมนูทดสอบค้าง ${STAMP}`;
const DISH_OUTSIDE = `เมนูทดสอบนอกพื้นที่ ${STAMP}`;
const DISH_STALL = `เมนูทดสอบแผง ${STAMP}`;
const DISH_CART = `เมนูทดสอบรถเข็น ${STAMP}`;
const DISH_DELIVERY = `เมนูทดสอบสั่ง ${STAMP}`;
const DISH_FORM_LOCK = `เมนูทดสอบล็อกฟอร์ม ${STAMP}`;
const DISH_FORM_HOURS = `เมนูทดสอบเติมเวลา ${STAMP}`;
const DISH_FORM_COURT = `เมนูทดสอบล็อกศูนย์ ${STAMP}`;
const DISH_FORM_OUTSIDE = `เมนูทดสอบฟอร์มนอกพื้นที่ ${STAMP}`;
const PRICE = "45";
const HOURS = "08:00-16:00";
const LAT = 18.8026;
const LON = 98.9516;
const OUTSIDE_LAT = 13.7563;
const OUTSIDE_LON = 100.5018;
const MOVED_LAT = 18.7883;
const MOVED_LON = 98.9853;
const COURT_NAME = `ศูนย์อาหารทดสอบแอดมิน ${STAMP}`;
const STALL_NAME = `ร้านแผงทดสอบแอดมิน ${STAMP}`;
const CART_NAME = `ร้านรถเข็นทดสอบแอดมิน ${STAMP}`;
const DELIVERY_NAME = `ร้านสั่งทดสอบแอดมิน ${STAMP}`;
const EMPTY_HOURS_SHOP = `ร้านไม่มีเวลาทดสอบ ${STAMP}`;
const FORM_OUTSIDE_SHOP = `ร้านฟอร์มนอกพื้นที่ ${STAMP}`;
const LANDMARK = "ข้างร้านน้ำ";
const ORDER_LINK = "https://example.com/order";

const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
  "base64",
);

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

async function collectActionIds(html, hints = []) {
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
      body.includes("correctPlace") ||
      body.includes("approvalAction") ||
      body.includes("placeCorrection") ||
      body.includes("password") ||
      hints.some((hint) => body.includes(hint))
    ) {
      for (const id of actionIdsFrom(body)) ids.add(id);
    }
  }
  return [...ids];
}

async function postAction(path, actionId, form, cookie = "") {
  form.set(`$ACTION_ID_${actionId}`, "");
  const headers = {
    Origin: new URL(APP).origin,
  };
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${APP}${path}`, {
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
  if (OSM_SECRET) {
    assert(!html.includes(OSM_SECRET), "/admin HTML leaked OSM_IMPORT_SECRET");
  }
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
    if (OSM_SECRET) {
      assert(!body.includes(OSM_SECRET), `${asset} leaked OSM_IMPORT_SECRET`);
    }
  }
}

async function insertShop(body) {
  const created = await rest("/rest/v1/shops", {
    key: SERVICE,
    method: "POST",
    prefer: "return=representation",
    body,
  });
  assert(
    created.status === 201 && Array.isArray(created.json) && created.json[0]?.id,
    `service shop insert failed: ${created.status} ${created.text}`,
  );
  return created.json[0];
}

async function insertCourt(body) {
  const created = await rest("/rest/v1/food_courts", {
    key: SERVICE,
    method: "POST",
    prefer: "return=representation",
    body,
  });
  assert(
    created.status === 201 && Array.isArray(created.json) && created.json[0]?.id,
    `service Food Court insert failed: ${created.status} ${created.text}`,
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
    `/rest/v1/shops?id=eq.${id}&select=id,name,searchable,kind,latitude,longitude,landmark,opening_hours,order_link,food_court_id`,
    { key: SERVICE },
  );
  assert(rows.status === 200, `service shop read failed: ${rows.status}`);
  assert(Array.isArray(rows.json) && rows.json.length === 1, `missing shop ${id}`);
  return rows.json[0];
}

async function readCourt(id) {
  const rows = await rest(
    `/rest/v1/food_courts?id=eq.${id}&select=id,name,latitude,longitude`,
    { key: SERVICE },
  );
  assert(rows.status === 200, `service Food Court read failed: ${rows.status}`);
  assert(Array.isArray(rows.json) && rows.json.length === 1, `missing court ${id}`);
  return rows.json[0];
}

async function uploadPhoto(path) {
  const response = await fetch(`${API}/storage/v1/object/photos/${path}`, {
    method: "POST",
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
      "Content-Type": "image/jpeg",
    },
    body: JPEG,
  });
  const text = await response.text();
  return { status: response.status, text };
}

async function cleanup({ shopIds, courtIds, submissionIds, photoPaths }) {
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
  for (const id of shopIds) {
    try {
      await rest(`/rest/v1/shops?id=eq.${id}`, {
        key: SERVICE,
        method: "DELETE",
      });
    } catch {
      // Ignore cleanup transport errors.
    }
  }
  for (const id of courtIds) {
    try {
      await rest(`/rest/v1/food_courts?id=eq.${id}`, {
        key: SERVICE,
        method: "DELETE",
      });
    } catch {
      // Ignore cleanup transport errors.
    }
  }
  for (const path of photoPaths) {
    try {
      await fetch(`${API}/storage/v1/object/photos/${path}`, {
        method: "DELETE",
        headers: {
          apikey: SERVICE,
          Authorization: `Bearer ${SERVICE}`,
        },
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
    const posted = await postAction("/admin", actionId, form);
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
    const posted = await postAction("/admin", actionId, form, cookie);
    last = `${actionId} HTTP ${posted.status} ${posted.text.slice(0, 160)}`;
    const after = await readSubmission(submissionId);
    if (after.status !== before.status) return after;
  }
  throw new Error(`admin ${action} did not change status; last ${last}`);
}

async function correctUntil(cookie, html, form, changed) {
  const actionIds = await collectActionIds(html);
  assert(actionIds.length > 0, "could not find a Server Action id on open /admin");
  let last = "";
  for (const actionId of actionIds) {
    const posted = await postAction("/admin", actionId, form, cookie);
    last = `${actionId} HTTP ${posted.status} ${posted.text.slice(0, 160)}`;
    if (await changed()) return;
  }
  throw new Error(`admin place correction did not apply; last ${last}`);
}

async function submitFormUntil(makeForm, found) {
  const formPage = await page("/form");
  const actionIds = await collectActionIds(formPage.html, [
    "submitBatch",
    "photoPath-",
  ]);
  assert(actionIds.length > 0, "could not find a Server Action id on /form");
  let last = "";
  for (const actionId of actionIds) {
    const posted = await postAction("/form", actionId, makeForm());
    last = `${actionId} HTTP ${posted.status} ${posted.text.slice(0, 160)}`;
    if (await found()) return;
  }
  throw new Error(`form Server Action did not apply; last ${last}`);
}

function almostEqual(left, right) {
  return Math.abs(Number(left) - Number(right)) < 0.00001;
}

console.log(`admin-approval seam target: ${APP}`);
console.log(`admin-approval catalog: ${new URL(API).origin}`);

const shopIds = [];
const courtIds = [];
const submissionIds = [];
const photoPaths = [];
let osmShopSnapshot = null;

try {
  const shop = await insertShop({
    name: SHOP_NAME,
    kind: "storefront",
    source: "contributor",
    searchable: false,
    latitude: LAT,
    longitude: LON,
    opening_hours: HOURS,
  });
  shopIds.push(shop.id);
  const approveRow = await insertSubmission(shop.id, DISH_APPROVE, Number(PRICE));
  const rejectRow = await insertSubmission(shop.id, DISH_REJECT, Number(PRICE));
  const hideRow = await insertSubmission(shop.id, DISH_HIDE, Number(PRICE));
  const pendingRow = await insertSubmission(shop.id, DISH_PENDING, Number(PRICE));
  submissionIds.push(approveRow.id, rejectRow.id, hideRow.id, pendingRow.id);

  const outsideShop = await insertShop({
    name: `${SHOP_NAME} นอก`,
    kind: "storefront",
    source: "contributor",
    searchable: false,
    latitude: OUTSIDE_LAT,
    longitude: OUTSIDE_LON,
    opening_hours: HOURS,
  });
  shopIds.push(outsideShop.id);
  const outsideRow = await insertSubmission(
    outsideShop.id,
    DISH_OUTSIDE,
    Number(PRICE),
  );
  submissionIds.push(outsideRow.id);

  const court = await insertCourt({
    name: COURT_NAME,
    latitude: LAT,
    longitude: LON,
  });
  courtIds.push(court.id);
  const stallA = await insertShop({
    name: STALL_NAME,
    kind: "storefront",
    source: "contributor",
    searchable: false,
    food_court_id: court.id,
    latitude: LAT,
    longitude: LON,
    landmark: LANDMARK,
    opening_hours: HOURS,
  });
  const stallB = await insertShop({
    name: `${STALL_NAME} บี`,
    kind: "storefront",
    source: "contributor",
    searchable: false,
    food_court_id: court.id,
    latitude: LAT,
    longitude: LON,
    landmark: "หน้าห้องน้ำ",
    opening_hours: HOURS,
  });
  shopIds.push(stallA.id, stallB.id);
  const stallRow = await insertSubmission(stallA.id, DISH_STALL, Number(PRICE));
  submissionIds.push(stallRow.id);

  const cart = await insertShop({
    name: CART_NAME,
    kind: "cart",
    source: "contributor",
    searchable: false,
    latitude: LAT,
    longitude: LON,
    landmark: LANDMARK,
  });
  shopIds.push(cart.id);
  const cartRow = await insertSubmission(cart.id, DISH_CART, Number(PRICE));
  submissionIds.push(cartRow.id);

  const delivery = await insertShop({
    name: DELIVERY_NAME,
    kind: "delivery_only",
    source: "contributor",
    searchable: false,
    order_link: ORDER_LINK,
  });
  shopIds.push(delivery.id);
  const deliveryRow = await insertSubmission(
    delivery.id,
    DISH_DELIVERY,
    Number(PRICE),
  );
  submissionIds.push(deliveryRow.id);

  const emptyHoursShop = await insertShop({
    name: EMPTY_HOURS_SHOP,
    kind: "storefront",
    source: "osm",
    searchable: true,
    latitude: LAT,
    longitude: LON,
  });
  shopIds.push(emptyHoursShop.id);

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
    await postAction("/admin", actionId, wrong);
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
    await postAction("/admin", actionId, unauthForm);
  }
  assert(
    (await readSubmission(approveRow.id)).status === "pending",
    "unauthenticated mutation changed Submission status",
  );
  assert(
    (await readShop(shop.id)).searchable === false,
    "unauthenticated mutation marked the Shop searchable",
  );

  const unauthRestore = new FormData();
  unauthRestore.set("id", rejectRow.id);
  unauthRestore.set("approvalAction", "restore");
  for (const actionId of lockedIds) {
    await postAction("/admin", actionId, unauthRestore);
  }
  const unauthPlace = new FormData();
  unauthPlace.set("placeCorrection", "shop-pin");
  unauthPlace.set("shopId", shop.id);
  unauthPlace.set("mapOrCoords", `${MOVED_LAT},${MOVED_LON}`);
  for (const actionId of lockedIds) {
    await postAction("/admin", actionId, unauthPlace);
  }
  assert(
    almostEqual((await readShop(shop.id)).latitude, LAT),
    "unauthenticated mutation moved the Shop pin",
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
  const anonShopPatch = await rest(`/rest/v1/shops?id=eq.${shop.id}`, {
    key: ANON,
    method: "PATCH",
    prefer: "return=representation",
    body: { latitude: MOVED_LAT, longitude: MOVED_LON, opening_hours: "00:00-01:00" },
  });
  const shopAfterAnon = await readShop(shop.id);
  assert(
    almostEqual(shopAfterAnon.latitude, LAT) && shopAfterAnon.opening_hours === HOURS,
    `anon PATCH changed Shop place fields; HTTP ${anonShopPatch.status} body ${anonShopPatch.text}`,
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
  assert(opened.html.includes("หน้าร้าน"), "unlocked /admin missing Shop Kind");
  assert(
    opened.html.includes(String(LAT)) && opened.html.includes(String(LON)),
    "unlocked /admin missing Shop coordinates",
  );
  assert(opened.html.includes(HOURS), "unlocked /admin missing opening hours");
  assert(
    opened.html.includes("google.com/maps"),
    "unlocked /admin missing Google Maps link",
  );
  assert(
    opened.html.includes(DISH_OUTSIDE) && opened.html.includes("อยู่นอกพื้นที่กิน"),
    "unlocked /admin missing outside-Eating-Area notice",
  );
  assert(opened.html.includes(COURT_NAME), "unlocked /admin missing Food Court name");
  assert(opened.html.includes(LANDMARK), "unlocked /admin missing stall landmark");
  assert(opened.html.includes(ORDER_LINK), "unlocked /admin missing order link");
  assert(
    !opened.html.includes('name="dishName"') &&
      !opened.html.includes('name="shopName"') &&
      !opened.html.includes('name="shopKind"'),
    "unlocked /admin rendered inputs for dish name, Shop name, or Shop Kind",
  );
  await secretsAbsent(opened.html);

  const hidePending = new FormData();
  hidePending.set("id", pendingRow.id);
  hidePending.set("approvalAction", "hide");
  const openIds = await collectActionIds(opened.html);
  for (const actionId of openIds) {
    await postAction("/admin", actionId, hidePending, cookie);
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
    (await readShop(shop.id)).searchable === false,
    "reject must leave searchable unchanged",
  );

  const afterReject = await page("/admin", cookie);
  assert(
    afterReject.html.includes(DISH_REJECT) &&
      afterReject.html.includes("รายการที่ปฏิเสธ"),
    "rejected Submission missing from /admin",
  );
  await decide(cookie, afterReject.html, rejectRow.id, "restore");
  assert(
    (await readSubmission(rejectRow.id)).status === "pending",
    "restore did not return rejected Submission to pending",
  );

  const afterRestoreReject = await page("/admin", cookie);
  await decide(cookie, afterRestoreReject.html, approveRow.id, "approve");
  assert(
    (await readSubmission(approveRow.id)).status === "approved",
    "approve did not set approved",
  );
  assert(
    (await readShop(shop.id)).searchable === true,
    "approve must set Shop searchable=true",
  );

  const typeahead = await rest(
    `/rest/v1/shops?id=eq.${shop.id}&searchable=eq.true&select=id,name,latitude,longitude`,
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
    (await readShop(shop.id)).searchable === true,
    "hide must not flip searchable back",
  );

  const afterHide = await page("/admin", cookie);
  assert(
    afterHide.html.includes(DISH_HIDE) && afterHide.html.includes("รายการที่ซ่อน"),
    "hidden Submission missing from /admin",
  );

  const anonHidden = await rest(
    `/rest/v1/submissions?id=eq.${hideRow.id}&select=id,status`,
    { key: ANON },
  );
  assert(
    Array.isArray(anonHidden.json) && anonHidden.json.length === 0,
    `anon must not read hidden Submissions, got ${anonHidden.text}`,
  );

  const anonRestore = await rest(`/rest/v1/submissions?id=eq.${hideRow.id}`, {
    key: ANON,
    method: "PATCH",
    prefer: "return=representation",
    body: { status: "approved" },
  });
  assert(
    (await readSubmission(hideRow.id)).status === "hidden",
    `anon restore changed status; HTTP ${anonRestore.status} body ${anonRestore.text}`,
  );

  await decide(cookie, afterHide.html, hideRow.id, "restore");
  assert(
    (await readSubmission(hideRow.id)).status === "approved",
    "restore did not return hidden Submission to approved",
  );
  assert(
    (await readShop(shop.id)).searchable === true,
    "restore hidden must keep or set the Shop searchable",
  );
  const anonRestored = await rest(
    `/rest/v1/submissions?id=eq.${hideRow.id}&select=id,status`,
    { key: ANON },
  );
  assert(
    Array.isArray(anonRestored.json) &&
      anonRestored.json.length === 1 &&
      anonRestored.json[0].status === "approved",
    "restored hidden Submission is not eligible for Diners",
  );

  const afterHiddenRestore = await page("/admin", cookie);
  const pinForm = new FormData();
  pinForm.set("placeCorrection", "shop-pin");
  pinForm.set("shopId", shop.id);
  pinForm.set("mapOrCoords", `${MOVED_LAT},${MOVED_LON}`);
  await correctUntil(cookie, afterHiddenRestore.html, pinForm, async () =>
    almostEqual((await readShop(shop.id)).latitude, MOVED_LAT),
  );
  const movedShop = await readShop(shop.id);
  assert(
    almostEqual(movedShop.latitude, MOVED_LAT) &&
      almostEqual(movedShop.longitude, MOVED_LON),
    "Shop pin correction did not update coordinates",
  );
  const typeaheadMoved = await rest(
    `/rest/v1/shops?id=eq.${shop.id}&searchable=eq.true&select=id,latitude,longitude`,
    { key: ANON },
  );
  assert(
    Array.isArray(typeaheadMoved.json) &&
      typeaheadMoved.json.length === 1 &&
      almostEqual(typeaheadMoved.json[0].latitude, MOVED_LAT) &&
      almostEqual(typeaheadMoved.json[0].longitude, MOVED_LON),
    `typeahead did not use corrected Shop coordinates, got ${typeaheadMoved.text}`,
  );

  const afterPin = await page("/admin", cookie);
  const hoursForm = new FormData();
  hoursForm.set("placeCorrection", "hours");
  hoursForm.set("shopId", shop.id);
  hoursForm.set("openingHours", "09:00-18:00");
  await correctUntil(cookie, afterPin.html, hoursForm, async () => {
    return (await readShop(shop.id)).opening_hours === "09:00-18:00";
  });

  const afterHours = await page("/admin", cookie);
  const landmarkForm = new FormData();
  landmarkForm.set("placeCorrection", "landmark");
  landmarkForm.set("shopId", cart.id);
  landmarkForm.set("landmark", "หน้าปากซอย");
  await correctUntil(cookie, afterHours.html, landmarkForm, async () => {
    return (await readShop(cart.id)).landmark === "หน้าปากซอย";
  });

  const afterLandmark = await page("/admin", cookie);
  const stallLandmarkForm = new FormData();
  stallLandmarkForm.set("placeCorrection", "landmark");
  stallLandmarkForm.set("shopId", stallA.id);
  stallLandmarkForm.set("landmark", "ข้างร้านกาแฟ");
  await correctUntil(cookie, afterLandmark.html, stallLandmarkForm, async () => {
    return (await readShop(stallA.id)).landmark === "ข้างร้านกาแฟ";
  });

  const afterStallLandmark = await page("/admin", cookie);
  const orderForm = new FormData();
  orderForm.set("placeCorrection", "order-link");
  orderForm.set("shopId", delivery.id);
  orderForm.set("orderLink", "https://example.com/new-order");
  await correctUntil(cookie, afterStallLandmark.html, orderForm, async () => {
    return (await readShop(delivery.id)).order_link === "https://example.com/new-order";
  });

  const afterOrder = await page("/admin", cookie);
  const courtPinForm = new FormData();
  courtPinForm.set("placeCorrection", "food-court-pin");
  courtPinForm.set("foodCourtId", court.id);
  courtPinForm.set("mapOrCoords", `${MOVED_LAT},${MOVED_LON}`);
  await correctUntil(cookie, afterOrder.html, courtPinForm, async () =>
    almostEqual((await readCourt(court.id)).latitude, MOVED_LAT),
  );
  const movedCourt = await readCourt(court.id);
  const movedStallA = await readShop(stallA.id);
  const movedStallB = await readShop(stallB.id);
  assert(
    almostEqual(movedCourt.latitude, MOVED_LAT) &&
      almostEqual(movedCourt.longitude, MOVED_LON),
    "Food Court pin correction did not update Food Court coordinates",
  );
  assert(
    almostEqual(movedStallA.latitude, MOVED_LAT) &&
      almostEqual(movedStallB.latitude, MOVED_LAT) &&
      almostEqual(movedStallA.longitude, MOVED_LON) &&
      almostEqual(movedStallB.longitude, MOVED_LON),
    "Food Court pin correction did not move stall Shop rows",
  );

  const photoLock = `${crypto.randomUUID()}.jpg`;
  const photoHours = `${crypto.randomUUID()}.jpg`;
  const photoCourt = `${crypto.randomUUID()}.jpg`;
  const photoOutside = `${crypto.randomUUID()}.jpg`;
  photoPaths.push(photoLock, photoHours, photoCourt, photoOutside);
  for (const path of photoPaths) {
    const uploaded = await uploadPhoto(path);
    assert(
      uploaded.status === 200 || uploaded.status === 201,
      `anon photo upload failed: ${uploaded.status} ${uploaded.text}`,
    );
  }

  await submitFormUntil(
    () => {
      const form = new FormData();
      form.set("shopName", SHOP_NAME);
      form.set("shopKind", "storefront");
      form.set("stall", "no");
      form.set("shopId", shop.id);
      form.set("mapOrCoords", `${OUTSIDE_LAT},${OUTSIDE_LON}`);
      form.set("openingHours", "01:00-02:00");
      form.set("dishCount", "1");
      form.set("dishName-0", DISH_FORM_LOCK);
      form.set("price-0", "");
      form.set("photoPath-0", photoLock);
      return form;
    },
    async () => {
      const rows = await rest(
        `/rest/v1/submissions?dish_name=eq.${encodeURIComponent(DISH_FORM_LOCK)}&select=id,shop_id`,
        { key: SERVICE },
      );
      return Array.isArray(rows.json) && rows.json.length === 1;
    },
  );
  const lockedRows = await rest(
    `/rest/v1/submissions?dish_name=eq.${encodeURIComponent(DISH_FORM_LOCK)}&select=id,shop_id`,
    { key: SERVICE },
  );
  submissionIds.push(lockedRows.json[0].id);
  const shopAfterFormLock = await readShop(shop.id);
  assert(
    almostEqual(shopAfterFormLock.latitude, MOVED_LAT) &&
      almostEqual(shopAfterFormLock.longitude, MOVED_LON),
    "existing Shop submit overwrote catalog coordinates",
  );
  assert(
    shopAfterFormLock.opening_hours === "09:00-18:00",
    "existing Shop submit overwrote stored hours",
  );

  await submitFormUntil(
    () => {
      const form = new FormData();
      form.set("shopName", EMPTY_HOURS_SHOP);
      form.set("shopKind", "storefront");
      form.set("stall", "no");
      form.set("shopId", emptyHoursShop.id);
      form.set("mapOrCoords", `${OUTSIDE_LAT},${OUTSIDE_LON}`);
      form.set("openingHours", "10:00-20:00");
      form.set("dishCount", "1");
      form.set("dishName-0", DISH_FORM_HOURS);
      form.set("price-0", "");
      form.set("photoPath-0", photoHours);
      return form;
    },
    async () => {
      const rows = await rest(
        `/rest/v1/submissions?dish_name=eq.${encodeURIComponent(DISH_FORM_HOURS)}&select=id`,
        { key: SERVICE },
      );
      return Array.isArray(rows.json) && rows.json.length === 1;
    },
  );
  const hoursRows = await rest(
    `/rest/v1/submissions?dish_name=eq.${encodeURIComponent(DISH_FORM_HOURS)}&select=id`,
    { key: SERVICE },
  );
  submissionIds.push(hoursRows.json[0].id);
  const filledHoursShop = await readShop(emptyHoursShop.id);
  assert(
    filledHoursShop.opening_hours === "10:00-20:00",
    "missing hours on an existing Shop were not written immediately",
  );
  assert(
    almostEqual(filledHoursShop.latitude, LAT),
    "empty-hours submit overwrote catalog coordinates",
  );

  await submitFormUntil(
    () => {
      const form = new FormData();
      form.set("shopName", `${STALL_NAME} ฟอร์ม`);
      form.set("shopKind", "storefront");
      form.set("stall", "yes");
      form.set("foodCourtName", COURT_NAME);
      form.set("foodCourtId", court.id);
      form.set("foodCourtMapOrCoords", `${OUTSIDE_LAT},${OUTSIDE_LON}`);
      form.set("stallLandmark", "ริมทาง");
      form.set("openingHours", HOURS);
      form.set("dishCount", "1");
      form.set("dishName-0", DISH_FORM_COURT);
      form.set("price-0", "");
      form.set("photoPath-0", photoCourt);
      return form;
    },
    async () => {
      const rows = await rest(
        `/rest/v1/shops?name=eq.${encodeURIComponent(`${STALL_NAME} ฟอร์ม`)}&select=id,latitude,longitude,food_court_id`,
        { key: SERVICE },
      );
      return Array.isArray(rows.json) && rows.json.length === 1;
    },
  );
  const formStall = await rest(
    `/rest/v1/shops?name=eq.${encodeURIComponent(`${STALL_NAME} ฟอร์ม`)}&select=id,latitude,longitude,food_court_id`,
    { key: SERVICE },
  );
  shopIds.push(formStall.json[0].id);
  const formStallSubs = await rest(
    `/rest/v1/submissions?shop_id=eq.${formStall.json[0].id}&select=id`,
    { key: SERVICE },
  );
  for (const row of formStallSubs.json) submissionIds.push(row.id);
  const courtAfterForm = await readCourt(court.id);
  assert(
    almostEqual(courtAfterForm.latitude, MOVED_LAT) &&
      almostEqual(formStall.json[0].latitude, MOVED_LAT),
    "existing Food Court submit did not keep catalog coordinates",
  );

  await submitFormUntil(
    () => {
      const form = new FormData();
      form.set("shopName", FORM_OUTSIDE_SHOP);
      form.set("shopKind", "storefront");
      form.set("stall", "no");
      form.set("mapOrCoords", `${OUTSIDE_LAT},${OUTSIDE_LON}`);
      form.set("openingHours", HOURS);
      form.set("dishCount", "1");
      form.set("dishName-0", DISH_FORM_OUTSIDE);
      form.set("price-0", "");
      form.set("photoPath-0", photoOutside);
      return form;
    },
    async () => {
      const rows = await rest(
        `/rest/v1/shops?name=eq.${encodeURIComponent(FORM_OUTSIDE_SHOP)}&select=id,latitude,longitude`,
        { key: SERVICE },
      );
      return Array.isArray(rows.json) && rows.json.length === 1;
    },
  );
  const outsideCreated = await rest(
    `/rest/v1/shops?name=eq.${encodeURIComponent(FORM_OUTSIDE_SHOP)}&select=id,latitude,longitude`,
    { key: SERVICE },
  );
  shopIds.push(outsideCreated.json[0].id);
  const outsideSubs = await rest(
    `/rest/v1/submissions?shop_id=eq.${outsideCreated.json[0].id}&select=id`,
    { key: SERVICE },
  );
  for (const row of outsideSubs.json) submissionIds.push(row.id);
  assert(
    almostEqual(outsideCreated.json[0].latitude, OUTSIDE_LAT) &&
      almostEqual(outsideCreated.json[0].longitude, OUTSIDE_LON),
    "form rejected or moved a pin outside the Eating Area",
  );

  const osmPage = await page("/osm");
  assert(osmPage.status === 200, `GET /osm expected 200, got ${osmPage.status}`);
  assert(
    osmPage.html.includes("รหัสนำเข้า"),
    "/osm missing import secret field",
  );
  assert(
    !osmPage.html.includes("รหัสผ่าน") || osmPage.html.includes("รหัสนำเข้า"),
    "/osm asked for the admin password",
  );
  assert(
    !osmPage.html.includes(ADMIN_PASSWORD),
    "/osm HTML leaked ADMIN_PASSWORD",
  );

  if (OSM_SECRET) {
    let osmShops = await rest(
      "/rest/v1/shops?source=eq.osm&osm_id=not.is.null&select=id,name,latitude,longitude,opening_hours,osm_id&limit=1",
      { key: SERVICE },
    );
    if (!Array.isArray(osmShops.json) || osmShops.json.length === 0) {
      const importForm = new FormData();
      importForm.set("secret", OSM_SECRET);
      const imported = await fetch(`${APP}/api/osm-import`, {
        method: "POST",
        body: importForm,
      });
      assert(imported.ok, `OSM import failed: ${imported.status} ${await imported.text()}`);
      osmShops = await rest(
        "/rest/v1/shops?source=eq.osm&osm_id=not.is.null&select=id,name,latitude,longitude,opening_hours,osm_id&limit=1",
        { key: SERVICE },
      );
    }
    if (Array.isArray(osmShops.json) && osmShops.json.length === 1) {
      const osmShop = osmShops.json[0];
      osmShopSnapshot = { ...osmShop };
      const preservedHours = osmShop.opening_hours || "07:00-15:00";
      await rest(`/rest/v1/shops?id=eq.${osmShop.id}`, {
        key: SERVICE,
        method: "PATCH",
        prefer: "return=minimal",
        body: {
          name: `ชื่อที่แอดมินไม่ควรคง ${STAMP}`,
          latitude: MOVED_LAT,
          longitude: MOVED_LON,
          opening_hours: preservedHours,
        },
      });
      const importForm = new FormData();
      importForm.set("secret", OSM_SECRET);
      const imported = await fetch(`${APP}/api/osm-import`, {
        method: "POST",
        body: importForm,
      });
      const importedText = await imported.text();
      assert(
        imported.ok,
        `OSM refresh failed: ${imported.status} ${importedText}`,
      );
      const afterRefresh = await readShop(osmShop.id);
      assert(
        almostEqual(afterRefresh.latitude, MOVED_LAT) &&
          almostEqual(afterRefresh.longitude, MOVED_LON),
        "OSM refresh overwrote existing coordinates",
      );
      assert(
        afterRefresh.opening_hours === preservedHours,
        "OSM refresh overwrote filled hours",
      );
      assert(
        afterRefresh.name !== `ชื่อที่แอดมินไม่ควรคง ${STAMP}`,
        "OSM refresh did not update the Shop name",
      );
    }
  }
} finally {
  if (osmShopSnapshot) {
    try {
      await rest(`/rest/v1/shops?id=eq.${osmShopSnapshot.id}`, {
        key: SERVICE,
        method: "PATCH",
        prefer: "return=minimal",
        body: {
          name: osmShopSnapshot.name,
          latitude: osmShopSnapshot.latitude,
          longitude: osmShopSnapshot.longitude,
          opening_hours: osmShopSnapshot.opening_hours,
        },
      });
    } catch {
      // Ignore OSM snapshot restore errors.
    }
  }
  await cleanup({ shopIds, courtIds, submissionIds, photoPaths });
}

console.log("admin-approval seam: pass");
