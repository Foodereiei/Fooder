import { loadLocalEnv, requireEnv } from "./load-local-env.mjs";

loadLocalEnv();

const APP = process.env.FOODER_APP_URL ?? "http://localhost:3000";
const API = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const ANON = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const SERVICE = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const STAMP = Date.now();
const PICKED_SHOP = `ร้านแผงเลือกศูนย์ ${STAMP}`;
const NEW_SHOP = `ร้านแผงศูนย์ใหม่ ${STAMP}`;
const NEW_COURT = `ศูนย์อาหารทดสอบ ${STAMP}`;
const DISH_PICKED = `เมนูแผงเลือก ${STAMP}`;
const DISH_NEW = `เมนูแผงใหม่ ${STAMP}`;

const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
  "base64",
);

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

async function page(path) {
  const response = await fetch(`${APP}${path}`);
  const html = await response.text();
  return { status: response.status, html };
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
    if (body.includes("submitBatch") || body.includes("photoPath-")) {
      for (const id of actionIdsFrom(body)) ids.add(id);
    }
  }
  return [...ids];
}

async function postAction(actionId, form) {
  form.set(`$ACTION_ID_${actionId}`, "");
  const response = await fetch(`${APP}/form`, {
    method: "POST",
    headers: {
      Origin: new URL(APP).origin,
    },
    body: form,
  });
  const text = await response.text();
  return { status: response.status, text };
}

function stallForm({
  shopName,
  dishName,
  photoPath,
  foodCourtName,
  foodCourtMapOrCoords,
  foodCourtId,
}) {
  const form = new FormData();
  form.set("shopName", shopName);
  form.set("shopKind", "storefront");
  form.set("stall", "yes");
  form.set("foodCourtName", foodCourtName);
  form.set("foodCourtMapOrCoords", foodCourtMapOrCoords);
  form.set("stallLandmark", "ข้างร้านน้ำ");
  form.set("openingHours", "08:00-16:00");
  form.set("dishCount", "1");
  form.set("dishName-0", dishName);
  form.set("price-0", "35");
  form.set("photoPath-0", photoPath);
  if (foodCourtId) form.set("foodCourtId", foodCourtId);
  return form;
}

async function shopsNamed(name) {
  const shops = await rest(
    `/rest/v1/shops?name=eq.${encodeURIComponent(name)}&select=id,source,searchable,kind,food_court_id`,
    { key: SERVICE },
  );
  assert(shops.status === 200, `service shop lookup failed: ${shops.status}`);
  return Array.isArray(shops.json) ? shops.json : [];
}

async function courtsByOsmId(osmId) {
  const rows = await rest(
    `/rest/v1/food_courts?osm_id=eq.${encodeURIComponent(osmId)}&select=id,name,osm_id`,
    { key: SERVICE },
  );
  assert(rows.status === 200, `service Food Court osm lookup failed: ${rows.status}`);
  return Array.isArray(rows.json) ? rows.json : [];
}

async function courtsNamed(name) {
  const rows = await rest(
    `/rest/v1/food_courts?name=eq.${encodeURIComponent(name)}&select=id,name,osm_id`,
    { key: SERVICE },
  );
  assert(rows.status === 200, `service Food Court name lookup failed: ${rows.status}`);
  return Array.isArray(rows.json) ? rows.json : [];
}

async function submissionsFor(shopId) {
  const rows = await rest(
    `/rest/v1/submissions?shop_id=eq.${shopId}&select=id,status`,
    { key: SERVICE },
  );
  assert(rows.status === 200, `service submission lookup failed: ${rows.status}`);
  return Array.isArray(rows.json) ? rows.json : [];
}

async function deleteShopTree(shop) {
  const submissions = await submissionsFor(shop.id);
  for (const row of submissions) {
    await rest(`/rest/v1/submissions?id=eq.${row.id}`, {
      key: SERVICE,
      method: "DELETE",
    });
  }
  await rest(`/rest/v1/shops?id=eq.${shop.id}`, {
    key: SERVICE,
    method: "DELETE",
  });
}

async function submitUntilShop(actionIds, makeForm, shopName) {
  let lastAction = "";
  for (const actionId of actionIds) {
    const result = await postAction(actionId, makeForm());
    lastAction = `${actionId} HTTP ${result.status} ${result.text.slice(0, 240)}`;
    const created = await shopsNamed(shopName);
    if (created.length > 0) return created;
  }
  throw new Error(
    `form Server Action did not create Shop ${shopName}; last ${lastAction}`,
  );
}

console.log(`food-court-form seam target: ${APP}`);
console.log(`food-court-form catalog: ${new URL(API).origin}`);

const photoPicked = `${crypto.randomUUID()}.jpg`;
const photoNew = `${crypto.randomUUID()}.jpg`;
const photoPaths = [photoPicked, photoNew];
let importedCourt = null;
let createdNewCourtId = null;

try {
  const formPage = await page("/form");
  assert(formPage.status === 200, `GET /form expected 200, got ${formPage.status}`);
  assert(formPage.html.includes("ชื่อร้าน"), "/form missing Shop name field");
  assert(
    formPage.html.includes("ร้านนี้อยู่ในศูนย์อาหาร"),
    "/form missing stall checkbox",
  );

  const anonCourts = await rest(
    "/rest/v1/food_courts?osm_id=not.is.null&select=id,name,latitude,longitude,osm_id",
    { key: ANON },
  );
  assert(
    anonCourts.status === 200,
    `anon Food Court read failed: ${anonCourts.status}`,
  );
  assert(
    Array.isArray(anonCourts.json) && anonCourts.json.length > 0,
    "anon cannot read imported Food Courts",
  );
  importedCourt = anonCourts.json[0];
  assert(typeof importedCourt.osm_id === "string", "imported Food Court missing osm_id");

  const beforePick = await courtsByOsmId(importedCourt.osm_id);
  assert(
    beforePick.length === 1,
    `expected one imported Food Court for ${importedCourt.osm_id}, got ${beforePick.length}`,
  );

  const uploadedPicked = await uploadPhoto(photoPicked);
  assert(
    uploadedPicked.status === 200 || uploadedPicked.status === 201,
    `anon photo upload picked failed: ${uploadedPicked.status} ${uploadedPicked.text}`,
  );
  const uploadedNew = await uploadPhoto(photoNew);
  assert(
    uploadedNew.status === 200 || uploadedNew.status === 201,
    `anon photo upload new failed: ${uploadedNew.status} ${uploadedNew.text}`,
  );

  const actionIds = await collectActionIds(formPage.html);
  assert(actionIds.length > 0, "could not find a Server Action id on /form");

  const pickedShops = await submitUntilShop(
    actionIds,
    () =>
      stallForm({
        shopName: PICKED_SHOP,
        dishName: DISH_PICKED,
        photoPath: photoPicked,
        foodCourtName: importedCourt.name,
        foodCourtMapOrCoords: `${importedCourt.latitude},${importedCourt.longitude}`,
        foodCourtId: importedCourt.id,
      }),
    PICKED_SHOP,
  );
  assert(pickedShops.length === 1, `expected one picked stall Shop, got ${pickedShops.length}`);
  const pickedShop = pickedShops[0];
  assert(pickedShop.searchable === false, "picked stall Shop must stay unsearchable");
  assert(
    pickedShop.food_court_id === importedCourt.id,
    `picked stall Shop food_court_id ${pickedShop.food_court_id} != ${importedCourt.id}`,
  );

  const afterPick = await courtsByOsmId(importedCourt.osm_id);
  assert(
    afterPick.length === 1,
    `picked imported Food Court duplicated osm_id ${importedCourt.osm_id}: ${afterPick.length} rows`,
  );
  assert(
    afterPick[0].id === importedCourt.id,
    "picked imported Food Court id changed",
  );

  const newShops = await submitUntilShop(
    actionIds,
    () =>
      stallForm({
        shopName: NEW_SHOP,
        dishName: DISH_NEW,
        photoPath: photoNew,
        foodCourtName: NEW_COURT,
        foodCourtMapOrCoords: "18.8026,98.9516",
      }),
    NEW_SHOP,
  );
  assert(newShops.length === 1, `expected one new stall Shop, got ${newShops.length}`);
  const newShop = newShops[0];
  assert(newShop.searchable === false, "new stall Shop must stay unsearchable");

  const createdCourts = await courtsNamed(NEW_COURT);
  assert(
    createdCourts.length === 1,
    `new Food Court name should insert one row, got ${createdCourts.length}`,
  );
  createdNewCourtId = createdCourts[0].id;
  assert(
    createdCourts[0].osm_id == null,
    "contributor Food Court should not carry an osm_id",
  );
  assert(
    newShop.food_court_id === createdNewCourtId,
    `new stall Shop food_court_id ${newShop.food_court_id} != ${createdNewCourtId}`,
  );
} finally {
  try {
    for (const name of [PICKED_SHOP, NEW_SHOP]) {
      const shops = await shopsNamed(name);
      for (const shop of shops) await deleteShopTree(shop);
    }
    if (createdNewCourtId) {
      await rest(`/rest/v1/food_courts?id=eq.${createdNewCourtId}`, {
        key: SERVICE,
        method: "DELETE",
      });
    } else {
      const leftover = await courtsNamed(NEW_COURT);
      for (const court of leftover) {
        await rest(`/rest/v1/food_courts?id=eq.${court.id}`, {
          key: SERVICE,
          method: "DELETE",
        });
      }
    }
  } catch {
    // Catalog may be unreachable; still try photo cleanup.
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

console.log("food-court-form seam: pass");
