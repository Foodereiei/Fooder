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

async function upsertRows(
  table: "shops" | "food_courts",
  rows: Record<string, unknown>[],
): Promise<void> {
  if (rows.length === 0) return;
  const { url, serviceKey } = serviceSupabase();
  const chunkSize = 100;
  for (let index = 0; index < rows.length; index += chunkSize) {
    const chunk = rows.slice(index, index + chunkSize);
    const response = await fetch(
      `${url}/rest/v1/${table}?on_conflict=osm_id`,
      {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(chunk),
      },
    );
    if (!response.ok) {
      throw new Error("บันทึกไม่สำเร็จ");
    }
  }
}

async function deleteShopsByOsmIds(osmIds: string[]): Promise<void> {
  if (osmIds.length === 0) return;
  const { url, serviceKey } = serviceSupabase();
  const chunkSize = 100;
  for (let index = 0; index < osmIds.length; index += chunkSize) {
    const chunk = osmIds.slice(index, index + chunkSize);
    const response = await fetch(
      `${url}/rest/v1/shops?osm_id=in.(${chunk.join(",")})`,
      {
        method: "DELETE",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "return=minimal",
        },
      },
    );
    if (!response.ok) {
      throw new Error("บันทึกไม่สำเร็จ");
    }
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
    await upsertRows("shops", shops.map(shopRow));
    await upsertRows("food_courts", foodCourts.map(foodCourtRow));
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
