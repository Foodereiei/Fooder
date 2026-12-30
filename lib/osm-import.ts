import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import type { OsmPlace } from "./domain";
import { EATING_AREA_RING } from "./eating-area";
import {
  overpassFoodQuery,
  parseOverpassPlaces,
  placesInsideEatingArea,
} from "./osm";

const OVERPASS = "https://overpass-api.de/api/interpreter";
const USER_AGENT = "FooderOsmImport/1.0";

export type OsmImportResult =
  | { ok: true; shopCount: number; foodCourtCount: number }
  | { ok: false; message: string };

function secretsMatch(given: string, expected: string): boolean {
  const left = createHash("sha256").update(given).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

function serviceSupabase(): { url: string; serviceKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("ตั้งค่าระบบไม่ครบ");
  }
  return { url, serviceKey };
}

async function fetchOverpass(query: string): Promise<unknown> {
  let lastError = "Overpass ไม่ตอบ";
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(OVERPASS, {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ data: query }),
      });
      const text = await response.text();
      if (response.ok) return JSON.parse(text) as unknown;
      lastError = `Overpass ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Overpass ไม่ตอบ";
    }
    await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
  }
  throw new Error(lastError);
}

async function serviceFetch(
  path: string,
  init: {
    method?: string;
    body?: unknown;
    prefer?: string;
  } = {},
): Promise<unknown> {
  const { url, serviceKey } = serviceSupabase();
  const headers: Record<string, string> = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
  if (init.prefer) headers.Prefer = init.prefer;
  const response = await fetch(`${url}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!response.ok) throw new Error("บันทึกไม่สำเร็จ");
  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text) as unknown;
}

function osmIdFilter(osmIds: string[]): string {
  return osmIds.map((osmId) => encodeURIComponent(osmId)).join(",");
}

async function readExistingByOsmIds(
  table: "shops" | "food_courts",
  osmIds: string[],
  select: string,
): Promise<Record<string, unknown>[]> {
  if (osmIds.length === 0) return [];
  const rows: Record<string, unknown>[] = [];
  const chunkSize = 100;
  for (let index = 0; index < osmIds.length; index += chunkSize) {
    const chunk = osmIds.slice(index, index + chunkSize);
    const body = await serviceFetch(
      `/rest/v1/${table}?osm_id=in.(${osmIdFilter(chunk)})&select=${select}`,
    );
    if (!Array.isArray(body)) throw new Error("บันทึกไม่สำเร็จ");
    for (const row of body) {
      if (typeof row === "object" && row !== null) {
        rows.push(row as Record<string, unknown>);
      }
    }
  }
  return rows;
}

async function insertMissingRows(
  table: "shops" | "food_courts",
  rows: Record<string, unknown>[],
): Promise<void> {
  if (rows.length === 0) return;
  const chunkSize = 100;
  for (let index = 0; index < rows.length; index += chunkSize) {
    const chunk = rows.slice(index, index + chunkSize);
    await serviceFetch(`/rest/v1/${table}?on_conflict=osm_id`, {
      method: "POST",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: chunk,
    });
  }
}

async function patchByOsmId(
  table: "shops" | "food_courts",
  osmId: string,
  body: Record<string, unknown>,
  extraFilter = "",
): Promise<void> {
  await serviceFetch(
    `/rest/v1/${table}?osm_id=eq.${encodeURIComponent(osmId)}${extraFilter}`,
    {
      method: "PATCH",
      prefer: "return=minimal",
      body,
    },
  );
}

async function runPool<T>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      const item = items[index];
      if (item !== undefined) await work(item);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
    worker(),
  );
  await Promise.all(workers);
}

function hoursMissing(value: unknown): boolean {
  return value === null || value === undefined || value === "";
}

async function refreshShops(places: OsmPlace[]): Promise<void> {
  const existing = await readExistingByOsmIds(
    "shops",
    places.map((place) => place.osmId),
    "osm_id,opening_hours",
  );
  const existingByOsmId = new Map(
    existing
      .filter((row) => typeof row.osm_id === "string")
      .map((row) => [row.osm_id as string, row]),
  );
  const missing = places.filter((place) => !existingByOsmId.has(place.osmId));
  await insertMissingRows("shops", missing.map(shopRow));
  const existingPlaces = places.filter((place) =>
    existingByOsmId.has(place.osmId),
  );
  await runPool(existingPlaces, 20, async (place) => {
    const current = existingByOsmId.get(place.osmId);
    if (!current) return;
    await patchByOsmId("shops", place.osmId, {
      name: place.name,
      name_th: place.nameTh ?? null,
      name_en: place.nameEn ?? null,
    });
    if (hoursMissing(current.opening_hours) && place.openingHours) {
      const hoursFilter =
        current.opening_hours === ""
          ? "&opening_hours=eq."
          : "&opening_hours=is.null";
      await patchByOsmId(
        "shops",
        place.osmId,
        { opening_hours: place.openingHours },
        hoursFilter,
      );
    }
  });
}

async function refreshFoodCourts(places: OsmPlace[]): Promise<void> {
  const existing = await readExistingByOsmIds(
    "food_courts",
    places.map((place) => place.osmId),
    "osm_id",
  );
  const existingIds = new Set(
    existing
      .filter((row) => typeof row.osm_id === "string")
      .map((row) => row.osm_id as string),
  );
  const missing = places.filter((place) => !existingIds.has(place.osmId));
  await insertMissingRows("food_courts", missing.map(foodCourtRow));
  const existingPlaces = places.filter((place) => existingIds.has(place.osmId));
  await runPool(existingPlaces, 20, async (place) => {
    await patchByOsmId("food_courts", place.osmId, { name: place.name });
  });
}

async function deleteShopsByOsmIds(osmIds: string[]): Promise<void> {
  if (osmIds.length === 0) return;
  const chunkSize = 100;
  for (let index = 0; index < osmIds.length; index += chunkSize) {
    const chunk = osmIds.slice(index, index + chunkSize);
    await serviceFetch(`/rest/v1/shops?osm_id=in.(${osmIdFilter(chunk)})`, {
      method: "DELETE",
      prefer: "return=minimal",
    });
  }
}

function shopRow(place: OsmPlace): Record<string, unknown> {
  return {
    name: place.name,
    kind: "storefront",
    latitude: place.lat,
    longitude: place.lon,
    source: "osm",
    searchable: true,
    osm_id: place.osmId,
    opening_hours: place.openingHours ?? null,
    name_th: place.nameTh ?? null,
    name_en: place.nameEn ?? null,
  };
}

function foodCourtRow(place: OsmPlace): Record<string, unknown> {
  return {
    name: place.name,
    latitude: place.lat,
    longitude: place.lon,
    osm_id: place.osmId,
  };
}

export async function importOsmPlaces(secret: string): Promise<OsmImportResult> {
  const expected = process.env.OSM_IMPORT_SECRET;
  if (!expected) return { ok: false, message: "ตั้งค่าระบบไม่ครบ" };
  if (!secret || !secretsMatch(secret, expected)) {
    return { ok: false, message: "รหัสนำเข้าไม่ถูกต้อง" };
  }

  try {
    const body = await fetchOverpass(overpassFoodQuery(EATING_AREA_RING));
    const inside = placesInsideEatingArea(
      parseOverpassPlaces(body),
      EATING_AREA_RING,
    );
    const shops = inside.filter((place) => place.kind === "shop");
    const foodCourts = inside.filter((place) => place.kind === "food_court");
    await refreshShops(shops);
    await refreshFoodCourts(foodCourts);
    await deleteShopsByOsmIds(foodCourts.map((place) => place.osmId));
    return {
      ok: true,
      shopCount: shops.length,
      foodCourtCount: foodCourts.length,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "นำเข้าไม่สำเร็จ กรุณาลองใหม่";
    return { ok: false, message };
  }
}
