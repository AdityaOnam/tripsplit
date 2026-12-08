import { describe, expect, it } from "vitest";
import { haversineKm } from "./geo";

describe("haversineKm", () => {
  const delhi = { lat: 28.6139, lng: 77.209 };
  const jaipur = { lat: 26.9124, lng: 75.7873 };

  it("is zero for the same point and symmetric", () => {
    expect(haversineKm(delhi, delhi)).toBe(0);
    expect(haversineKm(delhi, jaipur)).toBeCloseTo(haversineKm(jaipur, delhi), 9);
  });

  it("matches the known great-circle distance Delhi to Jaipur (~236 km)", () => {
    expect(haversineKm(delhi, jaipur)).toBeGreaterThan(230);
    expect(haversineKm(delhi, jaipur)).toBeLessThan(242);
  });
});
