import { describe, expect, it } from "vitest";
import { formatGuests, formatMoney, formatStayDate, plural } from "./format";

describe("formatMoney", () => {
  it("shows cents only when there are any", () => {
    expect(formatMoney(200, "USD")).toBe("$200");
    expect(formatMoney(245.5, "USD")).toBe("$245.50");
    expect(formatMoney(1234.5, "USD", 0)).toBe("$1,235");
  });

  it("uses the hotel's currency", () => {
    expect(formatMoney(150, "EUR")).toBe("€150");
  });
});

describe("formatStayDate", () => {
  it("formats UTC-midnight dates without shifting the day", () => {
    const d = new Date("2026-12-18T00:00:00Z");
    expect(formatStayDate(d)).toBe("Fri, Dec 18");
    expect(formatStayDate(d, true)).toBe("Fri, Dec 18, 2026");
  });
});

describe("plural", () => {
  it("adds an s except for one", () => {
    expect(plural(1, "night")).toBe("1 night");
    expect(plural(0, "room")).toBe("0 rooms");
    expect(plural(3, "night")).toBe("3 nights");
  });
});

describe("formatGuests", () => {
  it("lists adults, and children when there are any", () => {
    expect(formatGuests(2, 0)).toBe("2 adults");
    expect(formatGuests(1, 1)).toBe("1 adult, 1 child");
    expect(formatGuests(2, 3)).toBe("2 adults, 3 children");
  });
});
