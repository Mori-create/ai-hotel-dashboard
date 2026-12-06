import { describe, expect, it } from "vitest";
import { addDays, daysBetween, expandDates, parseIsoDate, toIsoDate, utcToday } from "./dates";

describe("utcToday", () => {
  it("drops the time of day", () => {
    expect(utcToday(new Date("2026-12-06T23:59:00Z")).toISOString()).toBe("2026-12-06T00:00:00.000Z");
  });
});

describe("parseIsoDate", () => {
  it("parses valid dates as UTC midnight", () => {
    expect(parseIsoDate("2026-02-28")?.toISOString()).toBe("2026-02-28T00:00:00.000Z");
  });

  it.each(["", "2026-2-28", "2026-02-30", "2026-13-01", "not a date", null, undefined])("rejects %s", (v) => {
    expect(parseIsoDate(v)).toBeNull();
  });
});

describe("expandDates", () => {
  const from = parseIsoDate("2026-12-07")!; // a Monday
  const to = parseIsoDate("2026-12-13")!; // the Sunday after

  it("includes both ends when every weekday is chosen", () => {
    const dates = expandDates(from, to, [0, 1, 2, 3, 4, 5, 6]).map(toIsoDate);
    expect(dates).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  });

  it("keeps only the chosen weekdays", () => {
    expect(expandDates(from, to, [5, 6]).map(toIsoDate)).toEqual(["2026-12-11", "2026-12-12"]);
  });

  it("is empty when the range is backwards", () => {
    expect(expandDates(to, from, [0, 1, 2, 3, 4, 5, 6])).toEqual([]);
  });
});

describe("addDays / daysBetween", () => {
  it("round-trips across a month end", () => {
    const d = parseIsoDate("2026-12-30")!;
    expect(toIsoDate(addDays(d, 3))).toBe("2027-01-02");
    expect(daysBetween(d, addDays(d, 3))).toBe(3);
  });
});
