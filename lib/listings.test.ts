import { describe, expect, it } from "vitest";
import { canEditHotel, canManageHotel, modifierToPercent, parseRoomNumbers, percentToModifier, slugify } from "./listings";

describe("slugify", () => {
  it("joins name and city", () => {
    expect(slugify("Old Town Inn", "Kyoto")).toBe("old-town-inn-kyoto");
  });

  it("strips accents and punctuation", () => {
    expect(slugify("Hôtel L'Étoile & Spa", "São Paulo")).toBe("hotel-l-etoile-spa-sao-paulo");
  });

  it("falls back when nothing usable is left", () => {
    expect(slugify("東京", "!!")).toBe("hotel");
  });

  it("caps the length without a trailing dash", () => {
    const slug = slugify("a".repeat(59), "b");
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("permissions", () => {
  it("lets admins, owners and managers edit, but not front desk", () => {
    expect(canEditHotel("ADMIN", undefined)).toBe(true);
    expect(canEditHotel("OWNER", "OWNER")).toBe(true);
    expect(canEditHotel("STAFF", "MANAGER")).toBe(true);
    expect(canEditHotel("STAFF", "FRONT_DESK")).toBe(false);
    expect(canEditHotel("OWNER", undefined)).toBe(false);
  });

  it("keeps submit-for-review and delete to owners and admins", () => {
    expect(canManageHotel("ADMIN", undefined)).toBe(true);
    expect(canManageHotel("OWNER", "OWNER")).toBe(true);
    expect(canManageHotel("STAFF", "MANAGER")).toBe(false);
  });
});

describe("parseRoomNumbers", () => {
  it("expands ranges and keeps single rooms", () => {
    expect(parseRoomNumbers("101-103, 110 2a")).toEqual({ numbers: ["101", "102", "103", "110", "2A"] });
  });

  it("keeps zero padding from the start of a range", () => {
    expect(parseRoomNumbers("08-10")).toEqual({ numbers: ["08", "09", "10"] });
  });

  it.each([
    ["", "Enter at least one room number."],
    ["105-101", '"105-101" goes backwards.'],
    ["1-500", '"1-500" is too many rooms at once (max 200).'],
    ["101, 101", "Room 101 is listed twice."],
    ["10#", `"10#" isn't a valid room number. Use letters and digits, e.g. 101 or 12B.`],
  ])("rejects %j", (input, error) => {
    expect(parseRoomNumbers(input)).toEqual({ error });
  });
});

describe("rate plan modifiers", () => {
  it("converts both ways", () => {
    expect(percentToModifier(-10)).toBe(0.9);
    expect(percentToModifier(12.5)).toBe(1.125);
    expect(modifierToPercent(0.9)).toBe(-10);
    expect(modifierToPercent(1)).toBe(0);
  });
});
