import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import {
  ADMIN_LOCKED_COPY,
  ADMIN_PREVIEW_COPY,
  ADMIN_WRONG_PASSWORD_COPY,
  nextApprovalStatus,
  type AdminGate,
  type AdminQueue,
  type AdminSubmission,
  type ApprovalAction,
  type ApprovalResult,
  type SubmissionStatus,
} from "./domain";

const SESSION_COOKIE = "fooder_admin";
const SESSION_PAYLOAD = "fooder-admin-unlocked";
const SUBMISSION_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function shopNameFrom(value: unknown): string {
  if (isRecord(value) && typeof value.name === "string") return value.name;
  if (Array.isArray(value) && value.length === 1) return shopNameFrom(value[0]);
  throw new Error("Shop name missing");
}

function photoUrl(photoPath: string): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("ตั้งค่าระบบไม่ครบ");
  return `${url}/storage/v1/object/public/photos/${photoPath}`;
}

function parseAdminRow(value: unknown): AdminSubmission {
  if (!isRecord(value)) throw new Error("Submission row is not an object");
  const { id, shop_id, dish_name, photo_path, price, status, shops } = value;
  if (typeof id !== "string") throw new Error("Submission id missing");
  if (typeof shop_id !== "string") throw new Error("Submission shop_id missing");
  if (typeof dish_name !== "string") throw new Error("Submission dish_name missing");
  if (typeof photo_path !== "string") throw new Error("Submission photo_path missing");
  const listing: AdminSubmission = {
    id,
    dishName: dish_name,
    photoPath: photo_path,
    photoUrl: photoUrl(photo_path),
    shopId: shop_id,
    shopName: shopNameFrom(shops),
    status: parseStatus(status),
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
  if (value === "approve" || value === "reject" || value === "hide") {
    return value;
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

async function readQueueRows(status: "pending" | "approved"): Promise<AdminSubmission[]> {
  const rows = await serviceRest(
    `/rest/v1/submissions?status=eq.${status}&select=id,shop_id,dish_name,photo_path,price,status,shops(name)&order=dish_name.asc`,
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
  const [pending, approved] = await Promise.all([
    readQueueRows("pending"),
    readQueueRows("approved"),
  ]);
  return { pending, approved };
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
  if (!SUBMISSION_ID.test(submissionId)) {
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

    if (action === "approve") {
      const shops = await serviceRest(
        `/rest/v1/shops?id=eq.${shopId}&select=id,searchable`,
        {
          method: "PATCH",
          prefer: "return=representation",
          body: { searchable: true },
        },
      );
      if (
        !Array.isArray(shops) ||
        shops.length !== 1 ||
        !isRecord(shops[0]) ||
        shops[0].searchable !== true
      ) {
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
