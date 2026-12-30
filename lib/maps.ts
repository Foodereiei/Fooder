export type Coords = {
  latitude: number;
  longitude: number;
};

export function googleMapsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps?q=${latitude},${longitude}`;
}

const SHORT_LINK_HOSTS = new Set(["maps.app.goo.gl", "goo.gl"]);

function inRange(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function coords(latitude: number, longitude: number): Coords | null {
  if (!inRange(latitude, longitude)) return null;
  return { latitude, longitude };
}

function pairFrom(text: string): Coords | null {
  const match = text
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  return coords(Number(match[1]), Number(match[2]));
}

function tryUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/** Parse coordinates from a map string. Short links need expand then parse. */
export function parseMapOrCoords(text: string): Coords | null {
  const raw = text.trim();
  if (!raw) return null;

  const rawPair = pairFrom(raw);
  if (rawPair) return rawPair;

  const geo = raw.match(/^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
  if (geo) return coords(Number(geo[1]), Number(geo[2]));

  const bang = raw.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bang) return coords(Number(bang[1]), Number(bang[2]));

  const at = raw.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (at) return coords(Number(at[1]), Number(at[2]));

  const url = tryUrl(raw);
  if (url) {
    const q = url.searchParams.get("q");
    if (q) {
      const parsed = pairFrom(q);
      if (parsed) return parsed;
    }
    const query = url.searchParams.get("query");
    if (query) {
      const parsed = pairFrom(query);
      if (parsed) return parsed;
    }
  }

  const q = raw.match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (q) return coords(Number(q[1]), Number(q[2]));

  const query = raw.match(/[?&]query=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (query) return coords(Number(query[1]), Number(query[2]));

  return null;
}

function isShortLink(text: string): boolean {
  const url = tryUrl(text.trim());
  return url !== null && SHORT_LINK_HOSTS.has(url.hostname);
}

export async function resolveMapOrCoords(text: string): Promise<Coords> {
  const direct = parseMapOrCoords(text);
  if (direct) return direct;

  if (isShortLink(text)) {
    const response = await fetch(text.trim(), {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    const parsed = parseMapOrCoords(response.url);
    if (parsed) return parsed;
  }

  throw new Error("ไม่พบพิกัดจากลิงก์แผนที่");
}
