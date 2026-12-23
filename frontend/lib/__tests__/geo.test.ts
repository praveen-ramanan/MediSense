import { describe, expect, it } from "vitest";
import {
  bearingDegrees,
  distanceMeters,
  formatDistance,
  formatEta,
  MAX_RESULTS,
  parseOverpass,
  parsePlace,
  radarPosition,
  samplePharmacies,
  walkingMinutes,
} from "@/lib/geo";

const origin = { lat: 13.0827, lon: 80.2707 };

describe("geo helpers", () => {
  it("measures distance close to known values", () => {
    // 0.01 degrees of latitude is about 1.11 km anywhere on Earth.
    expect(distanceMeters(origin, { lat: origin.lat + 0.01, lon: origin.lon })).toBeCloseTo(1112, -1);
    expect(distanceMeters(origin, origin)).toBe(0);
  });

  it("gives compass bearings", () => {
    expect(bearingDegrees(origin, { lat: origin.lat + 0.01, lon: origin.lon })).toBeCloseTo(0, 0);
    expect(bearingDegrees(origin, { lat: origin.lat, lon: origin.lon + 0.01 })).toBeCloseTo(90, 0);
    expect(bearingDegrees(origin, { lat: origin.lat - 0.01, lon: origin.lon })).toBeCloseTo(180, 0);
  });

  it("estimates walking time at 80 m per minute, at least 1 minute", () => {
    expect(walkingMinutes(800)).toBe(10);
    expect(walkingMinutes(5)).toBe(1);
    expect(formatEta(10)).toBe("10 min walk");
    expect(formatEta(75)).toBe("1 h 15 min walk");
  });

  it("formats distance", () => {
    expect(formatDistance(347)).toBe("350 m");
    expect(formatDistance(1530)).toBe("1.5 km");
  });

  it("places radar points inside the circle, clamping far points to the edge", () => {
    const north = radarPosition(1000, 0, 2000, 340);
    expect(north.x).toBeCloseTo(170);
    expect(north.y).toBeLessThan(170);
    const far = radarPosition(99999, 90, 2000, 340);
    expect(far.x).toBeCloseTo(340 - 14);
  });
});

describe("parseOverpass", () => {
  it("parses nodes and ways, sorts by distance and skips entries without coordinates", () => {
    const json = {
      elements: [
        { type: "node", id: 1, lat: origin.lat + 0.02, lon: origin.lon, tags: { name: "Far Pharmacy", opening_hours: "24/7" } },
        { type: "way", id: 2, center: { lat: origin.lat + 0.001, lon: origin.lon }, tags: { brand: "Near Brand", "addr:street": "Anna Salai", "addr:housenumber": "12" } },
        { type: "node", id: 3, tags: { name: "No coords" } },
        { type: "node", id: 4, lat: origin.lat, lon: origin.lon + 0.005 },
      ],
    };
    const list = parseOverpass(json, origin);
    expect(list.map((p) => p.name)).toEqual(["Near Brand", "Unnamed pharmacy", "Far Pharmacy"]);
    expect(list[0].address).toBe("12 Anna Salai");
    expect(list[2].openingHours).toBe("24/7");
  });

  it("keeps the nearest ones when there are many", () => {
    const elements = Array.from({ length: 60 }, (_, i) => ({ type: "node", id: i, lat: origin.lat + (60 - i) * 0.0001, lon: origin.lon }));
    const list = parseOverpass({ elements }, origin);
    expect(list).toHaveLength(MAX_RESULTS);
    expect(list[0].id).toContain("59");
  });

  it("reads a place search answer, or null when nothing was found", () => {
    expect(parsePlace([{ lat: "13.04", lon: "80.23", display_name: "T. Nagar, Chennai, India" }])).toEqual({ lat: 13.04, lon: 80.23, name: "T. Nagar, Chennai" });
    expect(parsePlace([])).toBeNull();
    expect(parsePlace({ error: "x" })).toBeNull();
  });

  it("returns an empty list for a malformed response", () => {
    expect(parseOverpass(null, origin)).toEqual([]);
    expect(parseOverpass({ remark: "timeout" }, origin)).toEqual([]);
  });

  it("labels sample pharmacies clearly as samples", () => {
    expect(samplePharmacies(origin).every((p) => p.name.startsWith("Sample") && p.id.startsWith("sample/"))).toBe(true);
  });
});
