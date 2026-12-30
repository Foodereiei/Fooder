import type {
  EatingAreaRing,
  OsmId,
  OsmPlace,
  SearchableFoodCourt,
  SearchableShop,
} from "./domain";

const OSM_ID = /^[nwr][1-9][0-9]*$/;
const SHOP_AMENITIES = new Set([
  "restaurant",
  "cafe",
  "fast_food",
  "ice_cream",
]);
const SHOP_SHOPS = new Set(["bakery", "ice_cream"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function tagMap(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const tags: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") tags[key] = entry;
  }
  return tags;
}

function textTag(tags: Record<string, string>, key: string): string | undefined {
  const value = tags[key]?.trim();
  return value ? value : undefined;
}

export function osmIdOf(type: unknown, id: unknown): OsmId | null {
  if (type !== "node" && type !== "way" && type !== "relation") return null;
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) return null;
  const osmId = `${type[0]}${id}`;
  return OSM_ID.test(osmId) ? osmId : null;
}

export function displayName(tags: Record<string, string>): string {
  return textTag(tags, "name") ?? textTag(tags, "name:th") ?? textTag(tags, "name:en") ?? "";
}

function namedRongAharn(tags: Record<string, string>): boolean {
  return [tags.name, tags["name:th"], tags["name:en"]].some(
    (value) => typeof value === "string" && value.includes("โรงอาหาร"),
  );
}

/** amenity=food_court or a โรงอาหาร name is a Food Court. Spec food and drink tags become Shops. */
export function classifyOsmTags(
  tags: Record<string, string>,
): OsmPlace["kind"] | null {
  if (tags.amenity === "food_court" || namedRongAharn(tags)) return "food_court";
  if (tags.amenity && SHOP_AMENITIES.has(tags.amenity)) return "shop";
  if (tags.shop && SHOP_SHOPS.has(tags.shop)) return "shop";
  return null;
}

export function coordinatesOf(element: Record<string, unknown>): {
  lat: number;
  lon: number;
} | null {
  if (element.type === "node") {
    if (typeof element.lat === "number" && typeof element.lon === "number") {
      return { lat: element.lat, lon: element.lon };
    }
    return null;
  }
  if (!isRecord(element.center)) return null;
  const { lat, lon } = element.center;
  if (typeof lat === "number" && typeof lon === "number") {
    return { lat, lon };
  }
  return null;
}

export function pointInEatingArea(
  lon: number,
  lat: number,
  ring: EatingAreaRing,
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]![0];
    const yi = ring[i]![1];
    const xj = ring[j]![0];
    const yj = ring[j]![1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function eatingAreaBbox(ring: EatingAreaRing): {
  south: number;
  west: number;
  north: number;
  east: number;
} {
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < west) west = lon;
    if (lon > east) east = lon;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  const pad = 0.002;
  return {
    south: south - pad,
    west: west - pad,
    north: north + pad,
    east: east + pad,
  };
}

export function parseOverpassPlaces(body: unknown): OsmPlace[] {
  if (!isRecord(body) || !Array.isArray(body.elements)) {
    throw new Error("Overpass response is not a list of elements");
  }

  const places: OsmPlace[] = [];
  for (const raw of body.elements) {
    if (!isRecord(raw)) continue;
    const osmId = osmIdOf(raw.type, raw.id);
    if (!osmId) continue;
    const tags = tagMap(raw.tags);
    const kind = classifyOsmTags(tags);
    if (!kind) continue;
    const name = displayName(tags);
    if (!name) continue;
    const coords = coordinatesOf(raw);
    if (!coords) continue;

    const place: OsmPlace = {
      osmId,
      name,
      lat: coords.lat,
      lon: coords.lon,
      kind,
    };
    const nameTh = textTag(tags, "name:th");
    const nameEn = textTag(tags, "name:en");
    const openingHours = textTag(tags, "opening_hours");
    if (nameTh) place.nameTh = nameTh;
    if (nameEn) place.nameEn = nameEn;
    if (openingHours) place.openingHours = openingHours;
    places.push(place);
  }
  return places;
}

export function placesInsideEatingArea(
  places: OsmPlace[],
  ring: EatingAreaRing,
): OsmPlace[] {
  return places.filter((place) =>
    pointInEatingArea(place.lon, place.lat, ring),
  );
}

export function shopMatchesQuery(
  shop: { name: string; nameTh?: string; nameEn?: string },
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return false;
  return [shop.name, shop.nameTh, shop.nameEn].some(
    (value) => typeof value === "string" && value.toLowerCase().includes(needle),
  );
}

export function parseSearchableShop(value: unknown): SearchableShop {
  if (!isRecord(value)) throw new Error("Shop row is not an object");
  const { id, name, latitude, longitude, opening_hours, osm_id, name_th, name_en } =
    value;
  if (typeof id !== "string") throw new Error("Shop id missing");
  if (typeof name !== "string") throw new Error("Shop name missing");
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    throw new Error("Shop coordinates missing");
  }
  const shop: SearchableShop = { id, name, latitude, longitude };
  if (typeof opening_hours === "string" && opening_hours) {
    shop.openingHours = opening_hours;
  }
  if (typeof osm_id === "string" && osm_id) shop.osmId = osm_id;
  if (typeof name_th === "string" && name_th) shop.nameTh = name_th;
  if (typeof name_en === "string" && name_en) shop.nameEn = name_en;
  return shop;
}

export function parseSearchableShops(body: unknown): SearchableShop[] {
  if (!Array.isArray(body)) throw new Error("Shop list is not a list");
  return body.map(parseSearchableShop);
}

export function foodCourtMatchesQuery(
  foodCourt: { name: string },
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return false;
  return foodCourt.name.toLowerCase().includes(needle);
}

export function parseSearchableFoodCourt(value: unknown): SearchableFoodCourt {
  if (!isRecord(value)) throw new Error("Food Court row is not an object");
  const { id, name, latitude, longitude, osm_id } = value;
  if (typeof id !== "string") throw new Error("Food Court id missing");
  if (typeof name !== "string") throw new Error("Food Court name missing");
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    throw new Error("Food Court coordinates missing");
  }
  const foodCourt: SearchableFoodCourt = { id, name, latitude, longitude };
  if (typeof osm_id === "string" && osm_id) foodCourt.osmId = osm_id;
  return foodCourt;
}

export function parseSearchableFoodCourts(body: unknown): SearchableFoodCourt[] {
  if (!Array.isArray(body)) throw new Error("Food Court list is not a list");
  return body.map(parseSearchableFoodCourt);
}

export function overpassFoodQuery(ring: EatingAreaRing): string {
  const { south, west, north, east } = eatingAreaBbox(ring);
  const bbox = `${south},${west},${north},${east}`;
  return `[out:json][timeout:60];
(
  nwr["amenity"~"^(restaurant|cafe|fast_food|food_court|ice_cream)$"](${bbox});
  nwr["shop"~"^(bakery|ice_cream)$"](${bbox});
);
out tags center;`;
}
