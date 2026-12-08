import { describe, expect, it } from "vitest";
import { addDays, diffDays, fmtRange, minutesBetween } from "./dates";

describe("calendar date helpers", () => {
  it("adds days across month, year and leap-day boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts whole days between dates in either direction", () => {
    expect(diffDays("2026-12-14", "2026-12-20")).toBe(6);
    expect(diffDays("2026-12-20", "2026-12-14")).toBe(-6);
    expect(diffDays("2026-12-14", "2026-12-14")).toBe(0);
  });

  it("formats ranges compactly", () => {
    expect(fmtRange("2026-12-14", "2026-12-14")).toBe("14 Dec");
    expect(fmtRange("2026-12-14", "2026-12-20")).toBe("14–20 Dec");
    expect(fmtRange("2026-12-28", "2027-01-03")).toBe("28 Dec – 3 Jan");
  });

  it("measures minutes between local date-times and rejects bad input", () => {
    expect(minutesBetween("2026-12-14T06:10", "2026-12-14T11:40")).toBe(330);
    expect(minutesBetween("2026-12-14T23:00", "2026-12-15T01:30")).toBe(150);
    expect(minutesBetween(null, "2026-12-14T06:10")).toBeNull();
    expect(minutesBetween("not a date", "2026-12-14T06:10")).toBeNull();
  });
});
