import { describe, expect, it } from "vitest";
import { formatMoney } from "./format";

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
