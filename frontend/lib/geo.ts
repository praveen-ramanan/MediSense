export type LatLng = { lat: number; lon: number };

export type Pharmacy = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  address: string | null;
  openingHours: string | null;
  phone: string | null;
  distanceM: number;
  bearingDeg: number;
  walkMin: number;
};

const EARTH_RADIUS_M = 6_371_000;
/** Average walking speed: 4.8 km/h = 80 m/min. */
export const WALK_M_PER_MIN = 80;

const rad = (d: number) => (d * Math.PI) / 180;

export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from a to b, 0 = north, 90 = east. */
export function bearingDegrees(a: LatLng, b: LatLng): number {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function walkingMinutes(distanceM: number): number {
  return Math.max(1, Math.round(distanceM / WALK_M_PER_MIN));
}

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}

export function formatEta(min: number): string {
  if (min < 60) return `${min} min walk`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `${h} h ${rest} min walk` : `${h} h walk`;
}

/** Place a point on a square radar of `size` px with the user in the centre. */
export function radarPosition(distanceM: number, bearingDeg: number, radiusM: number, size: number) {
  const r = (Math.min(distanceM, radiusM) / radiusM) * (size / 2 - 14);
  const theta = rad(bearingDeg);
  return { x: size / 2 + r * Math.sin(theta), y: size / 2 - r * Math.cos(theta) };
}

/** Overpass does not sort by distance, so ask for plenty and keep the nearest. */
export const MAX_RESULTS = 40;

export function overpassQuery(center: LatLng, radiusM: number): string {
  return `[out:json][timeout:20];(node(around:${Math.round(radiusM)},${center.lat},${center.lon})[amenity=pharmacy];way(around:${Math.round(radiusM)},${center.lat},${center.lon})[amenity=pharmacy];);out center 300;`;
}

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

/** Turn an Overpass API response into pharmacies sorted by distance. Skips entries without coordinates. */
export function parseOverpass(json: unknown, origin: LatLng): Pharmacy[] {
  const elements = (json as { elements?: OverpassElement[] } | null)?.elements;
  if (!Array.isArray(elements)) return [];
  const out: Pharmacy[] = [];
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (typeof lat !== "number" || typeof lon !== "number") continue;
    const tags = el.tags ?? {};
    const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
    const address = [street, tags["addr:city"]].filter(Boolean).join(", ") || null;
    const distanceM = distanceMeters(origin, { lat, lon });
    out.push({
      id: `${el.type}/${el.id}`,
      name: tags.name || tags.brand || "Unnamed pharmacy",
      lat,
      lon,
      address,
      openingHours: tags.opening_hours ?? null,
      phone: tags.phone ?? tags["contact:phone"] ?? null,
      distanceM,
      bearingDeg: bearingDegrees(origin, { lat, lon }),
      walkMin: walkingMinutes(distanceM),
    });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM).slice(0, MAX_RESULTS);
}

/** Clearly fake pharmacies around a point, used only when live data is unavailable. */
export function samplePharmacies(origin: LatLng): Pharmacy[] {
  const seeds = [
    { name: "Sample Care Pharmacy", d: 350, b: 40, hours: "24/7" },
    { name: "Sample Health Plus", d: 820, b: 160, hours: "Mo-Sa 08:00-22:00" },
    { name: "Sample City Medicals", d: 1300, b: 255, hours: null },
    { name: "Sample Wellness Chemist", d: 1900, b: 310, hours: "Mo-Su 09:00-21:00" },
    { name: "Sample Corner Drugstore", d: 2600, b: 95, hours: null },
  ];
  return seeds.map((s, i) => {
    const dLat = (s.d * Math.cos(rad(s.b))) / 111_320;
    const dLon = (s.d * Math.sin(rad(s.b))) / (111_320 * Math.cos(rad(origin.lat)));
    return {
      id: `sample/${i}`,
      name: s.name,
      lat: origin.lat + dLat,
      lon: origin.lon + dLon,
      address: null,
      openingHours: s.hours,
      phone: null,
      distanceM: s.d,
      bearingDeg: s.b,
      walkMin: walkingMinutes(s.d),
    };
  });
}

export function directionsUrl(p: { lat: number; lon: number }) {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=walking`;
}

/** First hit of a Nominatim place search, or null. */
export function parsePlace(json: unknown): (LatLng & { name: string }) | null {
  const hit = Array.isArray(json) ? (json[0] as { lat?: unknown; lon?: unknown; display_name?: unknown } | undefined) : undefined;
  const lat = Number(hit?.lat ?? NaN);
  const lon = Number(hit?.lon ?? NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, name: String(hit?.display_name ?? "").split(",").slice(0, 2).join(",") };
}
