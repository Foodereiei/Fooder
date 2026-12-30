import { loadLocalEnv, requireEnv } from "./load-local-env.mjs";

loadLocalEnv();

const APP = process.env.FOODER_APP_URL ?? "http://localhost:3000";
const API = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const ANON = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const SERVICE = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const IMPORT_SECRET = requireEnv("OSM_IMPORT_SECRET");
const RONG_AHARN_OSM_ID = "w553958619";
const RONG_AHARN_NAME = "โรงอาหารคณะบริหารธุรกิจ";
const CANTEEN_SHOP_NAME = "University Office Canteen";
const PANDA_SHOP_NAME = "Panda Food Court";

const EATING_AREA_RING = [
  [98.9450832, 18.7966114],
  [98.9485443, 18.7945845],
  [98.963775, 18.7902237],
  [98.9707273, 18.7945149],
  [98.9710259, 18.7982698],
  [98.9679227, 18.8012644],
  [98.9547854, 18.8082379],
  [98.9546044, 18.8083273],
  [98.9529146, 18.8091617],
  [98.9490898, 18.8105826],
  [98.9487196, 18.8106651],
  [98.948144, 18.810651],
  [98.9471902, 18.8092408],
  [98.9460355, 18.8055883],
  [98.9450832, 18.7966114],
];

function pointInEatingArea(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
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

async function page(path) {
  const response = await fetch(`${APP}${path}`);
  const html = await response.text();
  return { status: response.status, html };
}

async function postImport(secret) {
  const form = new FormData();
  form.set("secret", secret);
  const response = await fetch(`${APP}/api/osm-import`, {
    method: "POST",
    body: form,
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: response.status, text, json };
}

async function osmShopCount() {
  const rows = await rest("/rest/v1/shops?source=eq.osm&select=id", {
    key: SERVICE,
  });
  assert(rows.status === 200, `service osm shop count failed: ${rows.status}`);
  return Array.isArray(rows.json) ? rows.json.length : 0;
}

async function foodCourtCount() {
  const rows = await rest("/rest/v1/food_courts?osm_id=not.is.null&select=id", {
    key: SERVICE,
  });
  assert(rows.status === 200, `service food court count failed: ${rows.status}`);
  return Array.isArray(rows.json) ? rows.json.length : 0;
}

console.log(`osm-import seam target: ${APP}`);
console.log(`osm-import catalog: ${new URL(API).origin}`);

await rest("/rest/v1/shops?osm_id=eq.n999001", {
  key: SERVICE,
  method: "DELETE",
});

const osmPage = await page("/osm");
assert(osmPage.status === 200, `GET /osm expected 200, got ${osmPage.status}`);
assert(osmPage.html.includes('lang="th"'), "/osm missing lang=th");
assert(osmPage.html.includes("eating-area-map"), "/osm missing Eating Area map");
assert(
  osmPage.html.includes("นำเข้าสถานที่จาก OpenStreetMap") ||
    osmPage.html.includes("รหัสนำเข้า"),
  "/osm missing manual import form",
);
assert(
  osmPage.html.includes("leaflet") || osmPage.html.includes("eating-area-map"),
  "/osm missing Leaflet map host",
);
assert(
  !osmPage.html.includes(IMPORT_SECRET),
  "/osm HTML leaked OSM_IMPORT_SECRET",
);

const formPage = await page("/form");
assert(formPage.status === 200, `GET /form expected 200, got ${formPage.status}`);
assert(formPage.html.includes("ชื่อร้าน"), "/form missing Shop name field");

const anonOsmInsert = await rest("/rest/v1/shops", {
  key: ANON,
  method: "POST",
  prefer: "return=representation",
  body: {
    name: "ร้านทดสอบนำเข้า",
    kind: "storefront",
    source: "osm",
    searchable: true,
    osm_id: "n1",
    latitude: 18.8,
    longitude: 98.95,
  },
});
assert(
  anonOsmInsert.status !== 201,
  `anon must not import OSM Shops, got ${anonOsmInsert.status} ${anonOsmInsert.text}`,
);

const beforeBad = await osmShopCount();
const badImport = await postImport("wrong-secret");
assert(
  badImport.status === 401 || badImport.json?.ok === false,
  `wrong secret should fail, got ${badImport.status} ${badImport.text}`,
);
const afterBad = await osmShopCount();
assert(
  afterBad === beforeBad,
  `wrong secret changed OSM Shop count from ${beforeBad} to ${afterBad}`,
);

const imported = await postImport(IMPORT_SECRET);
assert(
  imported.status === 200 && imported.json?.ok === true,
  `import failed: ${imported.status} ${imported.text}`,
);

const afterFirst = await osmShopCount();
assert(afterFirst > 0, "import created no OSM Shops");
const courtsAfterFirst = await foodCourtCount();
assert(courtsAfterFirst > 0, "import created no Food Courts");

const shops = await rest(
  "/rest/v1/shops?source=eq.osm&select=id,name,kind,searchable,latitude,longitude,osm_id,opening_hours,name_th,name_en",
  { key: SERVICE },
);
assert(shops.status === 200, `service OSM shop read failed: ${shops.status}`);
assert(Array.isArray(shops.json) && shops.json.length > 0, "no OSM Shop rows");
for (const shop of shops.json) {
  assert(shop.kind === "storefront", `OSM Shop ${shop.id} kind is ${shop.kind}`);
  assert(shop.searchable === true, `OSM Shop ${shop.id} is not searchable`);
  assert(typeof shop.osm_id === "string", `OSM Shop ${shop.id} missing osm_id`);
  assert(
    pointInEatingArea(shop.longitude, shop.latitude, EATING_AREA_RING),
    `OSM Shop ${shop.name} is outside the Eating Area`,
  );
}

const courts = await rest(
  "/rest/v1/food_courts?osm_id=not.is.null&select=id,name,osm_id,latitude,longitude",
  { key: SERVICE },
);
assert(courts.status === 200, `service Food Court read failed: ${courts.status}`);
for (const court of courts.json) {
  assert(
    pointInEatingArea(court.longitude, court.latitude, EATING_AREA_RING),
    `Food Court ${court.name} is outside the Eating Area`,
  );
  const asShop = shops.json.find((shop) => shop.osm_id === court.osm_id);
  assert(!asShop, `Food Court ${court.osm_id} was also stored as a Shop`);
}

const rongCourt = courts.json.find((court) => court.osm_id === RONG_AHARN_OSM_ID);
assert(
  rongCourt,
  `${RONG_AHARN_NAME} osm_id ${RONG_AHARN_OSM_ID} missing from food_courts`,
);
const rongShop = shops.json.find((shop) => shop.osm_id === RONG_AHARN_OSM_ID);
assert(
  !rongShop,
  `${RONG_AHARN_NAME} osm_id ${RONG_AHARN_OSM_ID} still stored as a Shop`,
);
for (const shop of shops.json) {
  const names = [shop.name, shop.name_th, shop.name_en];
  assert(
    !names.some(
      (value) => typeof value === "string" && value.includes("โรงอาหาร"),
    ),
    `searchable Shop name contains โรงอาหาร: ${shop.name}`,
  );
}
assert(
  shops.json.some((shop) => shop.name === CANTEEN_SHOP_NAME),
  `${CANTEEN_SHOP_NAME} should stay a Shop`,
);
assert(
  shops.json.some((shop) => shop.name === PANDA_SHOP_NAME),
  `${PANDA_SHOP_NAME} should stay a Shop`,
);

const anonShops = await rest(
  "/rest/v1/shops?searchable=eq.true&select=id,name,latitude,longitude,opening_hours,name_th,name_en",
  { key: ANON },
);
assert(
  anonShops.status === 200,
  `anon searchable shop read failed: ${anonShops.status}`,
);
assert(
  Array.isArray(anonShops.json) && anonShops.json.length > 0,
  "anon cannot read searchable OSM Shops",
);
for (const shop of anonShops.json) {
  const names = [shop.name, shop.name_th, shop.name_en];
  assert(
    !names.some(
      (value) => typeof value === "string" && value.includes("โรงอาหาร"),
    ),
    `anon searchable Shop name contains โรงอาหาร: ${shop.name}`,
  );
}

const contributor = await rest("/rest/v1/shops", {
  key: SERVICE,
  method: "POST",
  prefer: "return=representation",
  body: {
    name: `ร้านผู้ส่งทดสอบ ${Date.now()}`,
    kind: "cart",
    source: "contributor",
    searchable: false,
  },
});
assert(
  contributor.status === 201,
  `service contributor shop insert failed: ${contributor.status}`,
);
const contributorId = contributor.json[0].id;

try {
  const anonContributor = await rest(
    `/rest/v1/shops?id=eq.${contributorId}&select=id,searchable`,
    { key: ANON },
  );
  assert(
    Array.isArray(anonContributor.json) && anonContributor.json.length === 0,
    "anon must not read unsearchable contributor Shops",
  );

  const second = await postImport(IMPORT_SECRET);
  assert(
    second.status === 200 && second.json?.ok === true,
    `second import failed: ${second.status} ${second.text}`,
  );
  const afterSecond = await osmShopCount();
  const courtsAfterSecond = await foodCourtCount();
  assert(
    afterSecond === afterFirst,
    `second import duplicated OSM Shops: ${afterFirst} then ${afterSecond}`,
  );
  assert(
    courtsAfterSecond === courtsAfterFirst,
    `second import duplicated Food Courts: ${courtsAfterFirst} then ${courtsAfterSecond}`,
  );

  const rongCourtAfter = await rest(
    `/rest/v1/food_courts?osm_id=eq.${RONG_AHARN_OSM_ID}&select=id,osm_id`,
    { key: SERVICE },
  );
  assert(
    rongCourtAfter.status === 200 &&
      Array.isArray(rongCourtAfter.json) &&
      rongCourtAfter.json.length === 1,
    `${RONG_AHARN_NAME} osm_id ${RONG_AHARN_OSM_ID} missing from food_courts after second import`,
  );
  const rongShopAfter = await rest(
    `/rest/v1/shops?osm_id=eq.${RONG_AHARN_OSM_ID}&select=id,osm_id`,
    { key: SERVICE },
  );
  assert(
    rongShopAfter.status === 200 &&
      Array.isArray(rongShopAfter.json) &&
      rongShopAfter.json.length === 0,
    `${RONG_AHARN_NAME} osm_id ${RONG_AHARN_OSM_ID} still stored as a Shop after second import`,
  );

  const formAfter = await page("/form");
  assert(
    formAfter.html.includes("ชื่อร้าน"),
    "/form missing Shop name after import",
  );
} finally {
  await rest(`/rest/v1/shops?id=eq.${contributorId}`, {
    key: SERVICE,
    method: "DELETE",
  });
}

console.log("osm-import seam: pass");
