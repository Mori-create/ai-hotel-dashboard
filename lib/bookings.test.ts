import { describe, expect, it } from "vitest";
import {
  actionBlockedReason, amountPaid, availableActions, cancellationTerms, checkAvailability, generateBookingCode, holdsRooms, quoteStay,
} from "./bookings";
import { addDays, parseIsoDate, stayNights } from "./dates";

const d = (iso: string) => parseIsoDate(iso)!;

describe("availableActions", () => {
  const stay = { checkIn: d("2026-12-10"), checkOut: d("2026-12-13") };

  it("offers confirm, cancel for a pending booking before arrival", () => {
    expect(availableActions({ ...stay, status: "PENDING" }, d("2026-12-01"))).toEqual(["confirm", "cancel"]);
  });

  it("allows check-in from the arrival date until the last night", () => {
    const b = { ...stay, status: "CONFIRMED" as const };
    expect(availableActions(b, d("2026-12-09"))).not.toContain("check_in");
    expect(availableActions(b, d("2026-12-10"))).toEqual(["check_in", "cancel", "no_show"]);
    expect(availableActions(b, d("2026-12-12"))).toContain("check_in");
    expect(availableActions(b, d("2026-12-13"))).not.toContain("check_in");
  });

  it("only allows check-out once checked in", () => {
    expect(availableActions({ ...stay, status: "CHECKED_IN" }, d("2026-12-11"))).toEqual(["check_out"]);
  });

  it("offers nothing for finished bookings", () => {
    for (const status of ["CHECKED_OUT", "CANCELLED", "NO_SHOW"] as const) {
      expect(availableActions({ ...stay, status }, d("2026-12-11"))).toEqual([]);
    }
  });

  it("explains date-blocked actions", () => {
    expect(actionBlockedReason("check_in", stay, d("2026-12-01"))).toMatch("2026-12-10");
    expect(actionBlockedReason("no_show", stay, d("2026-12-01"))).toMatch("arrival date");
    expect(actionBlockedReason("check_in", stay, d("2026-12-10"))).toBeNull();
  });
});

describe("holdsRooms", () => {
  it("is false only for cancelled and no-show", () => {
    expect(holdsRooms("CONFIRMED")).toBe(true);
    expect(holdsRooms("CHECKED_OUT")).toBe(true);
    expect(holdsRooms("CANCELLED")).toBe(false);
    expect(holdsRooms("NO_SHOW")).toBe(false);
  });
});

describe("quoteStay", () => {
  it("adjusts each night, rounds to cents, and multiplies by rooms", () => {
    const q = quoteStay([200, 215.5, 180], 0.9, 2);
    expect(q.nightly).toEqual([180, 193.95, 162]);
    expect(q.perRoom).toBe(535.95);
    expect(q.total).toBe(1071.9);
  });

  it("avoids floating point drift", () => {
    expect(quoteStay([0.1, 0.2], 1, 3).total).toBe(0.9);
  });
});

describe("checkAvailability", () => {
  const nights = stayNights(d("2026-12-10"), d("2026-12-13"));
  const rates = (over: Partial<{ unitsAvailable: number; closed: boolean; minStay: number }>[] = []) =>
    nights.map((date, i) => ({ date, unitsAvailable: 3, closed: false, minStay: 1, ...over[i] }));

  it("passes when every night has room", () => {
    expect(checkAvailability(nights, rates(), 3)).toBeNull();
  });

  it("reports nights without published rates", () => {
    expect(checkAvailability(nights, rates().slice(0, 2), 1)).toBe("No rates are published for 2026-12-12.");
  });

  it("reports closed and full nights", () => {
    expect(checkAvailability(nights, rates([{}, { closed: true }]), 1)).toBe("Closed for sale on 2026-12-11.");
    expect(checkAvailability(nights, rates([{ unitsAvailable: 1 }, {}, { unitsAvailable: 0 }]), 2)).toBe(
      "Not enough rooms left on 2026-12-10, 2026-12-12.",
    );
  });

  it("enforces the arrival night's minimum stay", () => {
    expect(checkAvailability(nights, rates([{ minStay: 4 }]), 1)).toBe("Stays arriving 2026-12-10 need at least 4 nights.");
    expect(checkAvailability(nights, rates([{}, { minStay: 5 }]), 1)).toBeNull();
  });

  it("counts nights the booking already holds as free, even if since closed", () => {
    const full = rates([{ unitsAvailable: 0, closed: true }, { unitsAvailable: 0 }, { unitsAvailable: 0 }]);
    expect(checkAvailability(nights, full, 1, nights.slice(0, 2))).toBe("Not enough rooms left on 2026-12-12.");
    expect(checkAvailability(nights, full, 1, nights)).toBeNull();
  });
});

describe("cancellationTerms", () => {
  const checkIn = d("2026-12-10");
  it("is free up to the plan's deadline", () => {
    const plan = { refundable: true, cancellationDays: 2 };
    expect(cancellationTerms(plan, checkIn, addDays(checkIn, -2)).free).toBe(true);
    expect(cancellationTerms(plan, checkIn, addDays(checkIn, -1)).free).toBe(false);
    expect(cancellationTerms(plan, checkIn, checkIn).label).toBe("Free cancellation until 2 days before arrival");
  });

  it("is never free for non-refundable plans", () => {
    expect(cancellationTerms({ refundable: false, cancellationDays: null }, checkIn, addDays(checkIn, -30))).toEqual({
      free: false,
      label: "Non-refundable",
    });
  });
});

describe("generateBookingCode", () => {
  it("makes HB- plus six unambiguous characters", () => {
    let i = 0;
    const code = generateBookingCode(() => i++);
    expect(code).toBe("HB-ABCDEF");
    expect(generateBookingCode((n) => n - 1)).toBe("HB-999999");
    expect(generateBookingCode(() => Math.floor(Math.random() * 32))).toMatch(/^HB-[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe("amountPaid", () => {
  it("sums only paid payments", () => {
    expect(amountPaid([
      { amount: 100.1, status: "PAID" },
      { amount: 50.2, status: "PAID" },
      { amount: 999, status: "REFUNDED" },
      { amount: 20, status: "PENDING" },
    ])).toBe(150.3);
  });
});
