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

/** New Shop a Contributor is creating on the form. */
export type ShopDraft =
  | {
      kind: "storefront";
      stall: false;
      name: string;
      mapOrCoords: string;
      openingHours: string;
    }
  | {
      kind: "storefront";
      stall: true;
      name: string;
      foodCourtName: string;
      foodCourtMapOrCoords: string;
      stallLandmark: string;
      openingHours: string;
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
