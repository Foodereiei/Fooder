import type { DishDraft, ShopDraft, SubmissionBatch } from "./domain";

const PHOTO_PATH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i;

function textField(formData: FormData, name: string): string {
  const value = formData.get(name);
  if (typeof value !== "string") return "";
  return value.trim();
}

function requireText(formData: FormData, name: string, label: string): string {
  const value = textField(formData, name);
  if (!value) throw new Error(`กรุณากรอก${label}`);
  return value;
}

function parsePrice(raw: string): number | undefined {
  if (!raw) return undefined;
  const price = Number(raw);
  if (!Number.isFinite(price) || price < 0) {
    throw new Error("ราคาไม่ถูกต้อง");
  }
  return price;
}

function parsePhotoPath(raw: string): string {
  if (!PHOTO_PATH.test(raw)) {
    throw new Error("ที่อยู่รูปไม่ถูกต้อง");
  }
  return raw;
}

const SHOP_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseShop(formData: FormData): ShopDraft {
  const name = requireText(formData, "shopName", "ชื่อร้าน");
  const kind = textField(formData, "shopKind");

  if (kind === "storefront") {
    const openingHours = requireText(formData, "openingHours", "เวลาเปิด");
    if (textField(formData, "stall") === "yes") {
      const draft: ShopDraft = {
        kind: "storefront",
        stall: true,
        name,
        foodCourtName: requireText(formData, "foodCourtName", "ชื่อศูนย์อาหาร"),
        foodCourtMapOrCoords: requireText(
          formData,
          "foodCourtMapOrCoords",
          "ลิงก์แผนที่หรือพิกัดของศูนย์อาหาร",
        ),
        stallLandmark: requireText(formData, "stallLandmark", "จุดสังเกตร้าน"),
        openingHours,
      };
      const existingFoodCourtId = textField(formData, "foodCourtId");
      if (existingFoodCourtId) {
        if (!SHOP_ID.test(existingFoodCourtId)) {
          throw new Error("ศูนย์อาหารที่เลือกไม่ถูกต้อง");
        }
        draft.existingFoodCourtId = existingFoodCourtId;
      }
      return draft;
    }
    const draft: ShopDraft = {
      kind: "storefront",
      stall: false,
      name,
      mapOrCoords: requireText(formData, "mapOrCoords", "ลิงก์แผนที่หรือพิกัด"),
      openingHours,
    };
    const existingShopId = textField(formData, "shopId");
    if (existingShopId) {
      if (!SHOP_ID.test(existingShopId)) {
        throw new Error("ร้านที่เลือกไม่ถูกต้อง");
      }
      draft.existingShopId = existingShopId;
    }
    return draft;
  }

  if (kind === "cart") {
    return {
      kind: "cart",
      name,
      mapOrCoords: requireText(formData, "mapOrCoords", "ลิงก์แผนที่หรือพิกัด"),
      landmark: requireText(formData, "landmark", "จุดสังเกต"),
    };
  }

  if (kind === "delivery_only") {
    const orderLink = requireText(formData, "orderLink", "ลิงก์สั่งอาหาร");
    try {
      new URL(orderLink);
    } catch {
      throw new Error("ลิงก์สั่งอาหารไม่ถูกต้อง");
    }
    return { kind: "delivery_only", name, orderLink };
  }

  throw new Error("กรุณาเลือกประเภทร้าน");
}

function parseDishes(formData: FormData): [DishDraft, ...DishDraft[]] {
  const count = Number(textField(formData, "dishCount"));
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("กรุณาใส่เมนูอย่างน้อยหนึ่งรายการ");
  }

  const dishes: DishDraft[] = [];
  for (let index = 0; index < count; index += 1) {
    const dish: DishDraft = {
      dishName: requireText(formData, `dishName-${index}`, "ชื่อเมนู"),
      photoPath: parsePhotoPath(textField(formData, `photoPath-${index}`)),
    };
    const price = parsePrice(textField(formData, `price-${index}`));
    if (price !== undefined) dish.price = price;
    dishes.push(dish);
  }

  const [first, ...rest] = dishes;
  if (first === undefined) {
    throw new Error("กรุณาใส่เมนูอย่างน้อยหนึ่งรายการ");
  }
  return [first, ...rest];
}

export function parseSubmissionBatch(formData: FormData): SubmissionBatch {
  return {
    shop: parseShop(formData),
    dishes: parseDishes(formData),
  };
}
