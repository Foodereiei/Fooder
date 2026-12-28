import type { Deck, MenuListing } from "./domain";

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

function parseApprovedRow(value: unknown): MenuListing {
  if (!isRecord(value)) {
    throw new Error("Submission row is not an object");
  }
  const { id, shop_id, dish_name, photo_path, price, status } = value;
  if (typeof id !== "string") throw new Error("Submission id missing");
  if (typeof shop_id !== "string") throw new Error("Submission shop_id missing");
  if (typeof dish_name !== "string") throw new Error("Submission dish_name missing");
  if (typeof photo_path !== "string") throw new Error("Submission photo_path missing");
  if (status !== "approved") {
    throw new Error("Catalog row is not an approved Submission");
  }
  const listing: MenuListing = {
    id,
    shopId: shop_id,
    dishName: dish_name,
    photoPath: photo_path,
  };
  const parsedPrice = parsePrice(price);
  if (parsedPrice !== undefined) listing.price = parsedPrice;
  return listing;
}

export function deckFromApprovedRows(rows: unknown): Deck {
  if (!Array.isArray(rows)) {
    throw new Error("Catalog response is not a list");
  }
  const listings = rows.map(parseApprovedRow);
  const [first, ...rest] = listings;
  if (first === undefined) return { kind: "empty" };
  return { kind: "listings", listings: [first, ...rest] };
}

export async function readDeck(): Promise<Deck> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Missing public Supabase URL or anon key");
  }

  const endpoint = new URL("/rest/v1/submissions", url);
  endpoint.searchParams.set("status", "eq.approved");
  endpoint.searchParams.set(
    "select",
    "id,shop_id,dish_name,photo_path,price,status",
  );

  const response = await fetch(endpoint, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Catalog read failed: ${response.status}`);
  }
  const body: unknown = await response.json();
  return deckFromApprovedRows(body);
}
