import { describe, expect, it } from "vitest";
import { toIsoDate } from "@/lib/dates";
import { changeStaySchema, newBookingSchema, paymentSchema } from "./bookings";

const valid = {
  ratePlanId: "rp1",
  rooms: "1",
  checkIn: "2026-12-20",
  checkOut: "2026-12-23",
  adults: "2",
  children: "0",
  firstName: " Ana ",
  lastName: "Silva",
  email: "Ana@Example.com",
  phone: "",
  country: "pt",
  source: "DIRECT",
  status: "CONFIRMED",
  specialRequests: "",
};

describe("newBookingSchema", () => {
  it("parses and normalises a form submission", () => {
    const r = newBookingSchema.parse(valid);
    expect(toIsoDate(r.checkIn)).toBe("2026-12-20");
    expect(r.firstName).toBe("Ana");
    expect(r.email).toBe("ana@example.com");
    expect(r.country).toBe("PT");
    expect(r.phone).toBeUndefined();
    expect(r.rooms).toBe(1);
  });

  it("rejects checkout on or before check-in", () => {
    const r = newBookingSchema.safeParse({ ...valid, checkOut: "2026-12-20" });
    expect(r.success).toBe(false);
    expect(r.error?.flatten().fieldErrors.checkOut).toEqual(["Check-out must be after check-in"]);
  });

  it("rejects very long stays and bad input", () => {
    expect(newBookingSchema.safeParse({ ...valid, checkOut: "2027-03-01" }).success).toBe(false);
    const r = newBookingSchema.safeParse({ ...valid, email: "nope", adults: "0", country: "Portugal" });
    expect(Object.keys(r.error!.flatten().fieldErrors).sort()).toEqual(["adults", "country", "email"]);
  });
});

describe("changeStaySchema", () => {
  it("only needs dates, guests and notes", () => {
    expect(changeStaySchema.safeParse({ checkIn: "2026-12-20", checkOut: "2026-12-21", adults: "1", children: "2" }).success).toBe(true);
  });
});

describe("paymentSchema", () => {
  it("requires a positive amount in cents", () => {
    expect(paymentSchema.safeParse({ amount: "12.50", method: "CASH" }).success).toBe(true);
    expect(paymentSchema.safeParse({ amount: "0", method: "CASH" }).success).toBe(false);
    expect(paymentSchema.safeParse({ amount: "1.234", method: "CASH" }).success).toBe(false);
    expect(paymentSchema.safeParse({ amount: "5", method: "BITCOIN" }).success).toBe(false);
  });
});
