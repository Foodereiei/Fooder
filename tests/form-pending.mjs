import { loadLocalEnv, requireEnv } from "./load-local-env.mjs";

loadLocalEnv();

const APP = process.env.FOODER_APP_URL ?? "https://fooder-livid.vercel.app";
const API = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const ANON = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const SERVICE = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const WAITING = "รายการนี้รอการตรวจสอบ";
const STAMP = Date.now();
const SHOP_NAME = `ร้านทดสอบฟอร์ม ${STAMP}`;
const DISH_A = `เมนูทดสอบฟอร์มเอ ${STAMP}`;
const DISH_B = `เมนูทดสอบฟอร์มบี ${STAMP}`;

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

function batchForm(photoA, photoB) {
  const form = new FormData();
  form.set("shopName", SHOP_NAME);
  form.set("shopKind", "storefront");
  form.set("stall", "no");
  form.set("mapOrCoords", "18.8026,98.9516");
  form.set("openingHours", "08:00-16:00");
  form.set("dishCount", "2");
  form.set("dishName-0", DISH_A);
  form.set("price-0", "40");
  form.set("photoPath-0", photoA);
  form.set("dishName-1", DISH_B);
  form.set("price-1", "");
  form.set("photoPath-1", photoB);
  return form;
}

async function findCreated() {
  const shops = await rest(
    `/rest/v1/shops?name=eq.${encodeURIComponent(SHOP_NAME)}&select=id,source,searchable,kind`,
    { key: SERVICE },
  );
  assert(shops.status === 200, `service shop lookup failed: ${shops.status}`);
  return Array.isArray(shops.json) ? shops.json : [];
}

async function submissionsFor(shopId) {
  const rows = await rest(
    `/rest/v1/submissions?shop_id=eq.${shopId}&select=id,dish_name,photo_path,price,status`,
    { key: SERVICE },
  );
  assert(rows.status === 200, `service submission lookup failed: ${rows.status}`);
  return Array.isArray(rows.json) ? rows.json : [];
}

async function cleanup(photoPaths) {
  try {
    const shops = await findCreated();
    for (const shop of shops) {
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

console.log(`form-pending seam target: ${APP}`);
console.log(`form-pending catalog: ${new URL(API).origin}`);

const photoA = `${crypto.randomUUID()}.jpg`;
const photoB = `${crypto.randomUUID()}.jpg`;
const photoPaths = [photoA, photoB];

try {
  const formPage = await page("/form");
  assert(formPage.status === 200, `GET /form expected 200, got ${formPage.status}`);
  assert(formPage.html.includes('lang="th"'), "/form missing lang=th");
  assert(formPage.html.includes("ชื่อร้าน"), "/form missing Shop name field");
  assert(formPage.html.includes('accept="image/*"'), "/form missing image file input");
  assert(!formPage.html.includes("capture="), "/form must not force camera capture");
  assert(
    !formPage.html.includes("หน้านี้ยังไม่เปิดรับข้อมูล"),
    "/form still shows stub copy",
  );

  const homeBefore = await page("/");
  assert(homeBefore.status === 200, `GET / expected 200, got ${homeBefore.status}`);

  const uploadedA = await uploadPhoto(photoA);
  assert(
    uploadedA.status === 200 || uploadedA.status === 201,
    `anon photo upload A failed: ${uploadedA.status} ${uploadedA.text}`,
  );
  const uploadedB = await uploadPhoto(photoB);
  assert(
    uploadedB.status === 200 || uploadedB.status === 201,
    `anon photo upload B failed: ${uploadedB.status} ${uploadedB.text}`,
  );

  const actionIds = await collectActionIds(formPage.html);
  assert(actionIds.length > 0, "could not find a Server Action id on /form");

  let submitted = false;
  let lastAction = "";
  for (const actionId of actionIds) {
    const result = await postAction(actionId, batchForm(photoA, photoB));
    lastAction = `${actionId} HTTP ${result.status} ${result.text.slice(0, 240)}`;
    const created = await findCreated();
    if (created.length > 0) {
      submitted = true;
      break;
    }
  }
  assert(submitted, `form Server Action did not create the Shop; last ${lastAction}`);

  const shops = await findCreated();
  assert(shops.length === 1, `expected one created Shop, got ${shops.length}`);
  const shop = shops[0];
  assert(shop.source === "contributor", "new Shop source is not contributor");
  assert(shop.searchable === false, "new Shop must stay unsearchable");

  const submissions = await submissionsFor(shop.id);
  assert(submissions.length === 2, `expected two pending Submissions, got ${submissions.length}`);
  for (const row of submissions) {
    assert(row.status === "pending", `Submission ${row.id} is ${row.status}`);
  }
  const names = submissions.map((row) => row.dish_name);
  assert(
    names.includes(DISH_A) && names.includes(DISH_B),
    `dish names mismatch: ${names.join(", ")}`,
  );

  const anonPending = await rest(
    `/rest/v1/submissions?shop_id=eq.${shop.id}&select=id,status`,
    { key: ANON },
  );
  assert(
    Array.isArray(anonPending.json) && anonPending.json.length === 0,
    `anon must not read pending Submissions, got ${anonPending.text}`,
  );

  const patch = await rest(`/rest/v1/submissions?id=eq.${submissions[0].id}`, {
    key: ANON,
    method: "PATCH",
    prefer: "return=representation",
    body: { status: "approved" },
  });
  const afterPatch = await submissionsFor(shop.id);
  assert(
    afterPatch.every((row) => row.status === "pending"),
    `anon approve changed status; HTTP ${patch.status} body ${patch.text}`,
  );

  const homeAfter = await page("/");
  assert(homeAfter.status === 200, "GET / after pending submit expected 200");
  assert(
    !homeAfter.html.includes(DISH_A) && !homeAfter.html.includes(DISH_B),
    "pending dish names appeared on the Diner deck",
  );
  if (homeBefore.html.includes("ยังไม่มี Menu Listing")) {
    assert(
      homeAfter.html.includes("ยังไม่มี Menu Listing"),
      "pending Submissions filled the empty Diner deck",
    );
  }

  const formAfter = await page("/form");
  assert(
    formAfter.html.includes("ส่ง") || formAfter.html.includes(WAITING),
    "/form missing submit or waiting copy",
  );
} finally {
  await cleanup(photoPaths);
}

console.log("form-pending seam: pass");
