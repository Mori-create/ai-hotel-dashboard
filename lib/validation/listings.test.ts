import { describe, expect, it } from "vitest";
import { calendarUpdateSchema, formValues, hotelSchema, ratePlanSchema, roomTypeSchema } from "./listings";

const errorsOf = (r: { success: boolean; error?: { flatten(): { fieldErrors: Record<string, string[] | undefined> } } }) =>
  r.success ? {} : r.error!.flatten().fieldErrors;

describe("hotelSchema", () => {
  const valid = {
    name: "Harbourline Hotel",
    description: "",
    starRating: "4",
    address: "1 Circular Quay",
    city: "Sydney",
    country: "au",
    latitude: "",
    longitude: "",
    timezone: "Australia/Sydney",
    currency: "USD",
    checkInTime: "15:00",
    checkOutTime: "11:00",
    amenityIds: ["a1"],
  };

  it("accepts a valid hotel and normalises fields", () => {
    const r = hotelSchema.safeParse(valid);
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ country: "AU", starRating: 4, description: undefined, latitude: undefined });
  });

  it("rejects bad values with readable messages", () => {
    const r = hotelSchema.safeParse({ ...valid, country: "Australia", timezone: "Mars/Base", checkInTime: "3pm", starRating: "6" });
    expect(errorsOf(r)).toMatchObject({
      country: ["Use the 2-letter country code, e.g. AU"],
      timezone: ["Choose a time zone"],
      checkInTime: ["Check-in must be a time like 15:00"],
      starRating: ["Star rating must be at most 5"],
    });
  });

  it("needs both coordinates or neither", () => {
    expect(errorsOf(hotelSchema.safeParse({ ...valid, latitude: "-33.86" }))).toMatchObject({
      longitude: ["Enter both latitude and longitude, or neither"],
    });
    expect(hotelSchema.safeParse({ ...valid, latitude: "-33.86", longitude: "151.21" }).success).toBe(true);
  });
});

describe("roomTypeSchema", () => {
  const valid = { name: "Deluxe King", maxGuests: "2", bedConfig: "1 King", baseRate: "200", minRate: "150", maxRate: "320", amenityIds: [] };

  it("accepts valid rates", () => {
    expect(roomTypeSchema.safeParse(valid).success).toBe(true);
  });

  it("enforces min ≤ base ≤ max, like the database check", () => {
    expect(errorsOf(roomTypeSchema.safeParse({ ...valid, minRate: "250" }))).toMatchObject({ minRate: ["Must be at or below the base rate"] });
    expect(errorsOf(roomTypeSchema.safeParse({ ...valid, maxRate: "180" }))).toMatchObject({ maxRate: ["Must be at or above the base rate"] });
  });

  it("rejects more than 2 decimals", () => {
    expect(errorsOf(roomTypeSchema.safeParse({ ...valid, baseRate: "199.999" }))).toMatchObject({
      baseRate: ["Base rate can have at most 2 decimals"],
    });
  });
});

describe("ratePlanSchema", () => {
  const valid = { name: "Non-refundable", refundable: undefined, cancellationDays: "", mealPlan: "ROOM_ONLY", adjustmentPercent: "-10", active: "on" };

  it("reads checkboxes as booleans", () => {
    const r = ratePlanSchema.safeParse(valid);
    expect(r.data).toMatchObject({ refundable: false, active: true, adjustmentPercent: -10, cancellationDays: undefined });
  });

  it("rejects free cancellation on a non-refundable plan", () => {
    expect(errorsOf(ratePlanSchema.safeParse({ ...valid, cancellationDays: "3" }))).toHaveProperty("cancellationDays");
  });
});

describe("calendarUpdateSchema", () => {
  const valid = { roomTypeIds: ["rt1"], from: "2026-12-10", to: "2026-12-20", weekdays: ["5", "6"], price: "", minStay: "", availability: "close" };

  it("accepts a change and parses dates", () => {
    const r = calendarUpdateSchema.safeParse(valid);
    expect(r.success).toBe(true);
    expect(r.data?.from.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    expect(r.data?.weekdays).toEqual([5, 6]);
  });

  it("requires something to change", () => {
    expect(errorsOf(calendarUpdateSchema.safeParse({ ...valid, availability: "keep" }))).toHaveProperty("price");
  });

  it("rejects backwards and overly long ranges", () => {
    expect(errorsOf(calendarUpdateSchema.safeParse({ ...valid, to: "2026-12-01" }))).toHaveProperty("to");
    expect(errorsOf(calendarUpdateSchema.safeParse({ ...valid, to: "2028-01-01" }))).toHaveProperty("to");
  });
});

describe("formValues", () => {
  it("collects repeated fields into arrays and skips Next's action fields", () => {
    const fd = new FormData();
    fd.append("$ACTION_ID_abc", "");
    fd.append("name", "x");
    fd.append("weekdays", "1");
    fd.append("weekdays", "2");
    expect(formValues(fd, ["weekdays", "roomTypeIds"])).toEqual({ name: "x", weekdays: ["1", "2"], roomTypeIds: [] });
  });
});
