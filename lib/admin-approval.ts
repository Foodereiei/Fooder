import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import {
  ADMIN_LOCKED_COPY,
  ADMIN_PREVIEW_COPY,
  ADMIN_WRONG_PASSWORD_COPY,
  nextApprovalStatus,
  type AdminGate,
  type AdminPlace,
  type AdminQueue,
  type AdminSubmission,
  type ApprovalAction,
  type ApprovalResult,
  type PlaceCorrection,
  type ShopKind,
  type SubmissionStatus,
} from "./domain";
import { EATING_AREA_RING } from "./eating-area";
import { googleMapsUrl, resolveMapOrCoords } from "./maps";
import { pointInEatingArea } from "./osm";

const SESSION_COOKIE = "fooder_admin";
const SESSION_PAYLOAD = "fooder-admin-unlocked";
const ROW_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const QUEUE_SELECT =
  "id,shop_id,dish_name,photo_path,price,status,shops(id,name,kind,latitude,longitude,landmark,opening_hours,order_link,food_court_id,food_courts(id,name,latitude,longitude))";

function secretsMatch(given: string, expected: string): boolean {
  const left = createHash("sha256").update(given).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

function sessionToken(password: string): string {
  return createHmac("sha256", password).update(SESSION_PAYLOAD).digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function oneRecord(value: unknown): Record<string, unknown> | null {
  if (isRecord(value)) return value;
  if (Array.isArray(value) && value.length === 1 && isRecord(value[0])) {
    return value[0];
  }
  return null;
}

function parsePrice(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new Error("Submission price is not a number");
}

function parseStatus(value: unknown): SubmissionStatus {
  if (
    value === "pending" ||
    value === "approved" ||
    value === "rejected" ||
    value === "hidden"
  ) {
    return value;
  }
  throw new Error("Submission status is not valid");
}

function parseKind(value: unknown): ShopKind {
  if (value === "storefront" || value === "cart" || value === "delivery_only") {
    return value;
  }
  throw new Error("Shop kind is not valid");
}

function optionalText(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim() !== "") return value;
  return undefined;
}

function optionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return undefined;
}

function photoUrl(photoPath: string): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("ตั้งค่าระบบไม่ครบ");
  return `${url}/storage/v1/object/public/photos/${photoPath}`;
}

function parseAdminPlace(shopValue: unknown, shopId: string): AdminPlace {
  const shop = oneRecord(shopValue);
  if (!shop) throw new Error("Shop missing");
  if (typeof shop.name !== "string") throw new Error("Shop name missing");
  const kind = parseKind(shop.kind);
  const place: AdminPlace = {
    shopId,
    shopName: shop.name,
    kind,
    outsideEatingArea: false,
  };
  const latitude = optionalNumber(shop.latitude);
  const longitude = optionalNumber(shop.longitude);
  if (latitude !== undefined && longitude !== undefined) {
    place.latitude = latitude;
    place.longitude = longitude;
    place.mapsUrl = googleMapsUrl(latitude, longitude);
    place.outsideEatingArea = !pointInEatingArea(
      longitude,
      latitude,
      EATING_AREA_RING,
    );
  }
  const landmark = optionalText(shop.landmark);
  if (landmark) place.landmark = landmark;
  const openingHours = optionalText(shop.opening_hours);
  if (openingHours) place.openingHours = openingHours;
  const orderLink = optionalText(shop.order_link);
  if (orderLink) place.orderLink = orderLink;
  if (typeof shop.food_court_id === "string" && shop.food_court_id) {
    place.foodCourtId = shop.food_court_id;
    const foodCourt = oneRecord(shop.food_courts);
    if (foodCourt) {
      if (typeof foodCourt.name === "string") place.foodCourtName = foodCourt.name;
      const foodCourtLatitude = optionalNumber(foodCourt.latitude);
      const foodCourtLongitude = optionalNumber(foodCourt.longitude);
      if (foodCourtLatitude !== undefined) {
        place.foodCourtLatitude = foodCourtLatitude;
      }
      if (foodCourtLongitude !== undefined) {
        place.foodCourtLongitude = foodCourtLongitude;
      }
    }
  }
  return place;
}

function parseAdminRow(value: unknown): AdminSubmission {
  if (!isRecord(value)) throw new Error("Submission row is not an object");
  const { id, shop_id, dish_name, photo_path, price, status, shops } = value;
  if (typeof id !== "string") throw new Error("Submission id missing");
  if (typeof shop_id !== "string") throw new Error("Submission shop_id missing");
  if (typeof dish_name !== "string") throw new Error("Submission dish_name missing");
  if (typeof photo_path !== "string") throw new Error("Submission photo_path missing");
  const place = parseAdminPlace(shops, shop_id);
  const listing: AdminSubmission = {
    id,
    dishName: dish_name,
    photoPath: photo_path,
    photoUrl: photoUrl(photo_path),
    shopId: shop_id,
    shopName: place.shopName,
    status: parseStatus(status),
    place,
  };
  const parsedPrice = parsePrice(price);
  if (parsedPrice !== undefined) listing.price = parsedPrice;
  return listing;
}

function serviceSupabase(): { url: string; serviceKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("ตั้งค่าระบบไม่ครบ");
  }
  return { url, serviceKey };
}

async function serviceRest(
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
    cache: "no-store",
  });
  if (!response.ok) throw new Error("บันทึกไม่สำเร็จ");
  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text) as unknown;
}

export function previewAdminBlocked(): boolean {
  return process.env.VERCEL_ENV === "preview";
}

export function parseApprovalAction(value: unknown): ApprovalAction | null {
  if (
    value === "approve" ||
    value === "reject" ||
    value === "hide" ||
    value === "restore"
  ) {
    return value;
  }
  return null;
}

function textField(formData: FormData, name: string): string {
  const value = formData.get(name);
  if (typeof value !== "string") return "";
  return value.trim();
}

export function parsePlaceCorrection(formData: FormData): PlaceCorrection | null {
  const kind = textField(formData, "placeCorrection");
  if (kind === "shop-pin") {
    const shopId = textField(formData, "shopId");
    const mapOrCoords = textField(formData, "mapOrCoords");
    if (!ROW_ID.test(shopId) || !mapOrCoords) return null;
    return { kind, shopId, mapOrCoords };
  }
  if (kind === "food-court-pin") {
    const foodCourtId = textField(formData, "foodCourtId");
    const mapOrCoords = textField(formData, "mapOrCoords");
    if (!ROW_ID.test(foodCourtId) || !mapOrCoords) return null;
    return { kind, foodCourtId, mapOrCoords };
  }
  if (kind === "hours") {
    const shopId = textField(formData, "shopId");
    const openingHours = textField(formData, "openingHours");
    if (!ROW_ID.test(shopId) || !openingHours) return null;
    return { kind, shopId, openingHours };
  }
  if (kind === "landmark") {
    const shopId = textField(formData, "shopId");
    const landmark = textField(formData, "landmark");
    if (!ROW_ID.test(shopId) || !landmark) return null;
    return { kind, shopId, landmark };
  }
  if (kind === "order-link") {
    const shopId = textField(formData, "shopId");
    const orderLink = textField(formData, "orderLink");
    if (!ROW_ID.test(shopId) || !orderLink) return null;
    try {
      new URL(orderLink);
    } catch {
      return null;
    }
    return { kind, shopId, orderLink };
  }
  return null;
}

export async function readAdminGate(): Promise<AdminGate> {
  if (previewAdminBlocked()) return "locked";
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return "locked";
  const store = await cookies();
  const given = store.get(SESSION_COOKIE)?.value ?? "";
  if (!given) return "locked";
  if (!secretsMatch(given, sessionToken(expected))) return "locked";
  return "unlocked";
}

export async function unlockAdminSession(
  password: string,
): Promise<ApprovalResult> {
  if (previewAdminBlocked()) {
    return { ok: false, message: ADMIN_PREVIEW_COPY };
  }
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return { ok: false, message: "ตั้งค่าระบบไม่ครบ" };
  if (!password || !secretsMatch(password, expected)) {
    return { ok: false, message: ADMIN_WRONG_PASSWORD_COPY };
  }
  const store = await cookies();
  store.set(SESSION_COOKIE, sessionToken(expected), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
  return { ok: true };
}

async function readQueueRows(
  status: SubmissionStatus,
): Promise<AdminSubmission[]> {
  const rows = await serviceRest(
    `/rest/v1/submissions?status=eq.${status}&select=${QUEUE_SELECT}&order=dish_name.asc`,
  );
  if (!Array.isArray(rows)) throw new Error("Catalog response is not a list");
  return rows.map(parseAdminRow);
}

export async function readAdminQueue(): Promise<AdminQueue> {
  if (previewAdminBlocked()) {
    throw new Error(ADMIN_PREVIEW_COPY);
  }
  if ((await readAdminGate()) !== "unlocked") {
    throw new Error(ADMIN_LOCKED_COPY);
  }
  const [pending, approved, rejected, hidden] = await Promise.all([
    readQueueRows("pending"),
    readQueueRows("approved"),
    readQueueRows("rejected"),
    readQueueRows("hidden"),
  ]);
  return { pending, approved, rejected, hidden };
}

async function markShopSearchable(shopId: string): Promise<boolean> {
  const shops = await serviceRest(
    `/rest/v1/shops?id=eq.${shopId}&select=id,searchable`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: { searchable: true },
    },
  );
  return (
    Array.isArray(shops) &&
    shops.length === 1 &&
    isRecord(shops[0]) &&
    shops[0].searchable === true
  );
}

export async function applyApproval(
  submissionId: string,
  action: ApprovalAction,
): Promise<ApprovalResult> {
  if (previewAdminBlocked()) {
    return { ok: false, message: ADMIN_PREVIEW_COPY };
  }
  if ((await readAdminGate()) !== "unlocked") {
    return { ok: false, message: ADMIN_LOCKED_COPY };
  }
  if (!ROW_ID.test(submissionId)) {
    return { ok: false, message: "รายการไม่ถูกต้อง" };
  }

  try {
    const rows = await serviceRest(
      `/rest/v1/submissions?id=eq.${submissionId}&select=id,shop_id,status`,
    );
    if (!Array.isArray(rows) || rows.length !== 1 || !isRecord(rows[0])) {
      return { ok: false, message: "ไม่พบรายการ" };
    }
    const current = parseStatus(rows[0].status);
    const shopId = rows[0].shop_id;
    if (typeof shopId !== "string") {
      return { ok: false, message: "ไม่พบรายการ" };
    }
    const next = nextApprovalStatus(current, action);
    if (next === null) {
      return { ok: false, message: "เปลี่ยนสถานะนี้ไม่ได้" };
    }

    const updated = await serviceRest(
      `/rest/v1/submissions?id=eq.${submissionId}&status=eq.${current}`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: { status: next },
      },
    );
    if (!Array.isArray(updated) || updated.length !== 1) {
      return { ok: false, message: "เปลี่ยนสถานะนี้ไม่ได้" };
    }

    if (next === "approved") {
      if (!(await markShopSearchable(shopId))) {
        return { ok: false, message: "บันทึกไม่สำเร็จ" };
      }
    }

    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "บันทึกไม่สำเร็จ";
    return { ok: false, message };
  }
}

async function readShopPlace(shopId: string): Promise<{
  id: string;
  kind: ShopKind;
  foodCourtId: string | null;
} | null> {
  const rows = await serviceRest(
    `/rest/v1/shops?id=eq.${shopId}&select=id,kind,food_court_id`,
  );
  if (!Array.isArray(rows) || rows.length !== 1 || !isRecord(rows[0])) {
    return null;
  }
  if (typeof rows[0].id !== "string") return null;
  return {
    id: rows[0].id,
    kind: parseKind(rows[0].kind),
    foodCourtId:
      typeof rows[0].food_court_id === "string" ? rows[0].food_court_id : null,
  };
}

async function moveFoodCourtPin(
  foodCourtId: string,
  latitude: number,
  longitude: number,
): Promise<boolean> {
  const courts = await serviceRest(
    `/rest/v1/food_courts?id=eq.${foodCourtId}&select=id`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: { latitude, longitude },
    },
  );
  if (!Array.isArray(courts) || courts.length !== 1) return false;
  const shops = await serviceRest(
    `/rest/v1/shops?food_court_id=eq.${foodCourtId}&select=id,latitude,longitude`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: { latitude, longitude },
    },
  );
  if (!Array.isArray(shops)) return false;
  return shops.every(
    (shop) =>
      isRecord(shop) &&
      shop.latitude === latitude &&
      shop.longitude === longitude,
  );
}

async function patchShop(
  shopId: string,
  body: Record<string, unknown>,
): Promise<boolean> {
  const shops = await serviceRest(
    `/rest/v1/shops?id=eq.${shopId}&select=id`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body,
    },
  );
  return Array.isArray(shops) && shops.length === 1;
}

export async function applyPlaceCorrection(
  correction: PlaceCorrection,
): Promise<ApprovalResult> {
  if (previewAdminBlocked()) {
    return { ok: false, message: ADMIN_PREVIEW_COPY };
  }
  if ((await readAdminGate()) !== "unlocked") {
    return { ok: false, message: ADMIN_LOCKED_COPY };
  }

  try {
    if (correction.kind === "shop-pin") {
      const shop = await readShopPlace(correction.shopId);
      if (!shop) return { ok: false, message: "ไม่พบร้าน" };
      const coords = await resolveMapOrCoords(correction.mapOrCoords);
      if (shop.foodCourtId) {
        if (
          !(await moveFoodCourtPin(
            shop.foodCourtId,
            coords.latitude,
            coords.longitude,
          ))
        ) {
          return { ok: false, message: "บันทึกไม่สำเร็จ" };
        }
        return { ok: true };
      }
      if (
        !(await patchShop(shop.id, {
          latitude: coords.latitude,
          longitude: coords.longitude,
        }))
      ) {
        return { ok: false, message: "บันทึกไม่สำเร็จ" };
      }
      return { ok: true };
    }

    if (correction.kind === "food-court-pin") {
      const coords = await resolveMapOrCoords(correction.mapOrCoords);
      if (
        !(await moveFoodCourtPin(
          correction.foodCourtId,
          coords.latitude,
          coords.longitude,
        ))
      ) {
        return { ok: false, message: "ไม่พบศูนย์อาหาร" };
      }
      return { ok: true };
    }

    const shop = await readShopPlace(correction.shopId);
    if (!shop) return { ok: false, message: "ไม่พบร้าน" };

    if (correction.kind === "hours") {
      if (!(await patchShop(shop.id, { opening_hours: correction.openingHours }))) {
        return { ok: false, message: "บันทึกไม่สำเร็จ" };
      }
      return { ok: true };
    }

    if (correction.kind === "landmark") {
      if (shop.kind !== "cart" && !shop.foodCourtId) {
        return { ok: false, message: "แก้จุดสังเกตได้เฉพาะรถเข็นหรือร้านในศูนย์อาหาร" };
      }
      if (!(await patchShop(shop.id, { landmark: correction.landmark }))) {
        return { ok: false, message: "บันทึกไม่สำเร็จ" };
      }
      return { ok: true };
    }

    if (shop.kind !== "delivery_only") {
      return { ok: false, message: "แก้ลิงก์สั่งอาหารได้เฉพาะร้านสั่งอย่างเดียว" };
    }
    if (!(await patchShop(shop.id, { order_link: correction.orderLink }))) {
      return { ok: false, message: "บันทึกไม่สำเร็จ" };
    }
    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "บันทึกไม่สำเร็จ";
    return { ok: false, message };
  }
}
