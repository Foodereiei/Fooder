export type FoodCourt = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  osmId?: string;
};

export type ShopKind = "storefront" | "cart" | "delivery_only";

export type ShopSource = "osm" | "contributor";

export type Shop = {
  id: string;
  name: string;
  kind: ShopKind;
  foodCourtId?: string;
  latitude?: number;
  longitude?: number;
  landmark?: string;
  openingHours?: string;
  orderLink?: string;
  source: ShopSource;
  searchable: boolean;
  osmId?: string;
};

export type SubmissionStatus = "pending" | "approved" | "rejected" | "hidden";

export type ApprovalAction = "approve" | "reject" | "hide";

const APPROVAL_TRANSITIONS: {
  [Status in SubmissionStatus]?: {
    [Action in ApprovalAction]?: SubmissionStatus;
  };
} = {
  pending: { approve: "approved", reject: "rejected" },
  approved: { hide: "hidden" },
};

export function nextApprovalStatus(
  status: SubmissionStatus,
  action: ApprovalAction,
): SubmissionStatus | null {
  return APPROVAL_TRANSITIONS[status]?.[action] ?? null;
}

export type AdminSubmission = {
  id: string;
  dishName: string;
  photoPath: string;
  photoUrl: string;
  price?: number;
  shopId: string;
  shopName: string;
  status: SubmissionStatus;
};

export type AdminQueue = {
  pending: AdminSubmission[];
  approved: AdminSubmission[];
};

export type ApprovalResult =
  | { ok: true }
  | { ok: false; message: string };

export type AdminGate = "locked" | "unlocked";

export type Submission = {
  id: string;
  shopId: string;
  dishName: string;
  photoPath: string;
  price?: number;
  status: SubmissionStatus;
};

/** One approved Submission. Round one does not merge duplicates. */
export type MenuListing = {
  id: string;
  shopId: string;
  dishName: string;
  photoPath: string;
  price?: number;
};

export type Deck =
  | { kind: "empty" }
  | { kind: "listings"; listings: [MenuListing, ...MenuListing[]] };

/** OSM element id: n123, w123, or r123. */
export type OsmId = string;

/** Closed ring of [lon, lat] pairs. First vertex equals last. */
export type EatingAreaRing = [number, number][];

export type OsmPlace = {
  osmId: OsmId;
  name: string;
  nameTh?: string;
  nameEn?: string;
  lat: number;
  lon: number;
  openingHours?: string;
  kind: "shop" | "food_court";
};

export type SearchableShop = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  openingHours?: string;
  osmId?: string;
  nameTh?: string;
  nameEn?: string;
};

export type SearchableFoodCourt = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  osmId?: string;
};

/** New Shop a Contributor is creating on the form. */
export type ShopDraft =
  | {
      kind: "storefront";
      stall: false;
      name: string;
      mapOrCoords: string;
      openingHours: string;
      existingShopId?: string;
    }
  | {
      kind: "storefront";
      stall: true;
      name: string;
      foodCourtName: string;
      foodCourtMapOrCoords: string;
      stallLandmark: string;
      openingHours: string;
      existingFoodCourtId?: string;
    }
  | {
      kind: "cart";
      name: string;
      mapOrCoords: string;
      landmark: string;
    }
  | {
      kind: "delivery_only";
      name: string;
      orderLink: string;
    };

export type DishDraft = {
  dishName: string;
  photoPath: string;
  price?: number;
};

export type SubmissionBatch = {
  shop: ShopDraft;
  dishes: [DishDraft, ...DishDraft[]];
};

export const EMPTY_DECK_COPY = "ยังไม่มี Menu Listing";
export const FORM_LINK_COPY = "ไปที่ฟอร์ม";
export const NONEMPTY_DECK_COPY = "มี Menu Listing";
export const FORM_TITLE_COPY = "ส่งร้านและเมนู";
export const FORM_WAITING_COPY = "รายการนี้รอการตรวจสอบ";
export const FORM_MORE_COPY = "ส่งเพิ่ม";
export const ADMIN_TITLE_COPY = "แอดมิน";
export const ADMIN_PASSWORD_COPY = "รหัสผ่าน";
export const ADMIN_UNLOCK_COPY = "เข้าสู่ระบบ";
export const ADMIN_WRONG_PASSWORD_COPY = "รหัสผ่านไม่ถูกต้อง";
export const ADMIN_PENDING_COPY = "รายการรอตรวจ";
export const ADMIN_APPROVED_COPY = "รายการที่อนุมัติแล้ว";
export const ADMIN_APPROVE_COPY = "อนุมัติ";
export const ADMIN_REJECT_COPY = "ปฏิเสธ";
export const ADMIN_HIDE_COPY = "ซ่อน";
export const ADMIN_PRICE_COPY = "ราคา";
export const ADMIN_EMPTY_COPY = "ไม่มีรายการ";
export const ADMIN_PREVIEW_COPY = "หน้าพรีวิวใช้แอดมินไม่ได้";
export const ADMIN_LOCKED_COPY = "ต้องใส่รหัสผ่าน";
