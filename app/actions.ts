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
    const coords = await resolveMapOrCoords(shop.foodCourtMapOrCoords);
    const foodCourtId = crypto.randomUUID();
    return {
      foodCourt: {
        id: foodCourtId,
        name: shop.foodCourtName,
        latitude: coords.latitude,
        longitude: coords.longitude,
      },
      shop: {
        id,
        name: shop.name,
        kind: "storefront",
        food_court_id: foodCourtId,
        latitude: coords.latitude,
        longitude: coords.longitude,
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

    const shopId = crypto.randomUUID();
    const rows = await shopRow(shopId, batch.shop);
    if (rows.foodCourt) {
      await insertRow("food_courts", rows.foodCourt);
    }
    await insertRow("shops", rows.shop);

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
