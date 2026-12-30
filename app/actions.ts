"use server";

import { parseSubmissionBatch } from "@/lib/form-batch";
import { resolveMapOrCoords } from "@/lib/maps";
import type { ShopDraft } from "@/lib/domain";

export type SubmitBatchResult =
  | { ok: true }
  | { ok: false; message: string };

function publicSupabase(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("ตั้งค่าระบบไม่ครบ");
  }
  return { url, anonKey };
}

async function insertRow(
  table: "food_courts" | "shops" | "submissions",
  row: Record<string, unknown>,
): Promise<void> {
  const { url, anonKey } = publicSupabase();
  const response = await fetch(`${url}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  });
  if (!response.ok) {
    throw new Error("บันทึกไม่สำเร็จ");
  }
}

async function readFoodCourt(
  id: string,
): Promise<{ id: string; latitude: number; longitude: number }> {
  const { url, anonKey } = publicSupabase();
  const endpoint = new URL("/rest/v1/food_courts", url);
  endpoint.searchParams.set("id", `eq.${id}`);
  endpoint.searchParams.set("select", "id,latitude,longitude");
  const response = await fetch(endpoint, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("ค้นหาศูนย์อาหารไม่สำเร็จ");
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error("ไม่พบศูนย์อาหารที่เลือก");
  }
  const row = rows[0] as {
    id?: unknown;
    latitude?: unknown;
    longitude?: unknown;
  };
  if (typeof row.id !== "string") throw new Error("ไม่พบศูนย์อาหารที่เลือก");
  if (typeof row.latitude !== "number" || typeof row.longitude !== "number") {
    throw new Error("ไม่พบศูนย์อาหารที่เลือก");
  }
  return { id: row.id, latitude: row.latitude, longitude: row.longitude };
}

async function readSearchableShop(
  id: string,
): Promise<{ id: string; openingHours: string | null }> {
  const { url, anonKey } = publicSupabase();
  const endpoint = new URL("/rest/v1/shops", url);
  endpoint.searchParams.set("id", `eq.${id}`);
  endpoint.searchParams.set("searchable", "eq.true");
  endpoint.searchParams.set("select", "id,opening_hours");
  const response = await fetch(endpoint, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("ค้นหาร้านไม่สำเร็จ");
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error("ไม่พบร้านที่เลือก");
  }
  const row = rows[0] as { id?: unknown; opening_hours?: unknown };
  if (typeof row.id !== "string") throw new Error("ไม่พบร้านที่เลือก");
  return {
    id: row.id,
    openingHours: typeof row.opening_hours === "string" ? row.opening_hours : null,
  };
}

async function updateShopHours(id: string, openingHours: string): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("ตั้งค่าระบบไม่ครบ");
  const response = await fetch(`${url}/rest/v1/shops?id=eq.${id}`, {
    method: "PATCH",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ opening_hours: openingHours }),
  });
  if (!response.ok) throw new Error("บันทึกไม่สำเร็จ");
}

async function photoExists(path: string): Promise<boolean> {
  const { url } = publicSupabase();
  const response = await fetch(
    `${url}/storage/v1/object/public/photos/${path}`,
    { method: "GET", cache: "no-store" },
  );
  return response.ok;
}

async function shopRow(
  id: string,
  shop: ShopDraft,
): Promise<{
  shop: Record<string, unknown>;
  foodCourt?: Record<string, unknown>;
}> {
  if (shop.kind === "storefront" && shop.stall) {
    let foodCourtId: string;
    let latitude: number;
    let longitude: number;
    let foodCourt: Record<string, unknown> | undefined;
    if (shop.existingFoodCourtId) {
      const existing = await readFoodCourt(shop.existingFoodCourtId);
      foodCourtId = existing.id;
      latitude = existing.latitude;
      longitude = existing.longitude;
    } else {
      const coords = await resolveMapOrCoords(shop.foodCourtMapOrCoords);
      foodCourtId = crypto.randomUUID();
      latitude = coords.latitude;
      longitude = coords.longitude;
      foodCourt = {
        id: foodCourtId,
        name: shop.foodCourtName,
        latitude,
        longitude,
      };
    }
    return {
      foodCourt,
      shop: {
        id,
        name: shop.name,
        kind: "storefront",
        food_court_id: foodCourtId,
        latitude,
        longitude,
        landmark: shop.stallLandmark,
        opening_hours: shop.openingHours,
        source: "contributor",
        searchable: false,
      },
    };
  }

  if (shop.kind === "storefront") {
    const coords = await resolveMapOrCoords(shop.mapOrCoords);
    return {
      shop: {
        id,
        name: shop.name,
        kind: "storefront",
        latitude: coords.latitude,
        longitude: coords.longitude,
        opening_hours: shop.openingHours,
        source: "contributor",
        searchable: false,
      },
    };
  }

  if (shop.kind === "cart") {
    const coords = await resolveMapOrCoords(shop.mapOrCoords);
    return {
      shop: {
        id,
        name: shop.name,
        kind: "cart",
        latitude: coords.latitude,
        longitude: coords.longitude,
        landmark: shop.landmark,
        source: "contributor",
        searchable: false,
      },
    };
  }

  return {
    shop: {
      id,
      name: shop.name,
      kind: "delivery_only",
      order_link: shop.orderLink,
      source: "contributor",
      searchable: false,
    },
  };
}

export async function submitBatch(
  formData: FormData,
): Promise<SubmitBatchResult> {
  try {
    const batch = parseSubmissionBatch(formData);

    for (const dish of batch.dishes) {
      if (!(await photoExists(dish.photoPath))) {
        return { ok: false, message: "ยังอัปโหลดรูปไม่สำเร็จ" };
      }
    }

    let shopId = crypto.randomUUID();
    if (
      batch.shop.kind === "storefront" &&
      !batch.shop.stall &&
      batch.shop.existingShopId
    ) {
      const existing = await readSearchableShop(batch.shop.existingShopId);
      shopId = existing.id;
      if (!existing.openingHours && batch.shop.openingHours) {
        await updateShopHours(shopId, batch.shop.openingHours);
      }
    } else {
      const rows = await shopRow(shopId, batch.shop);
      if (rows.foodCourt) {
        await insertRow("food_courts", rows.foodCourt);
      }
      await insertRow("shops", rows.shop);
    }

    for (const dish of batch.dishes) {
      const submission: Record<string, unknown> = {
        id: crypto.randomUUID(),
        shop_id: shopId,
        dish_name: dish.dishName,
        photo_path: dish.photoPath,
        status: "pending",
      };
      if (dish.price !== undefined) submission.price = dish.price;
      await insertRow("submissions", submission);
    }

    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ส่งไม่สำเร็จ กรุณาลองใหม่";
    return { ok: false, message };
  }
}
