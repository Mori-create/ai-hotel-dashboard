// Pure helpers for listings management (no DB), so they can be unit tested.
import type { HotelMemberRole, Role } from "@/lib/generated/prisma/enums";

/** URL slug from a hotel's name and city, e.g. "Old Town Inn", "Kyoto" → "old-town-inn-kyoto". */
export function slugify(...parts: string[]) {
  return (
    parts
      .join(" ")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/g, "") || "hotel"
  );
}

/** Admins, owners and managers can change a hotel's listing; front desk staff can only look. */
export function canEditHotel(userRole: Role, memberRole: HotelMemberRole | undefined) {
  return userRole === "ADMIN" || memberRole === "OWNER" || memberRole === "MANAGER";
}

/** Submitting for review and deleting are for the hotel's owner (and admins). */
export function canManageHotel(userRole: Role, memberRole: HotelMemberRole | undefined) {
  return userRole === "ADMIN" || memberRole === "OWNER";
}

export const MAX_ROOMS_PER_ADD = 200;

/**
 * Parses a list of room numbers like "101-105, 110, 2A" into
 * ["101", "102", "103", "104", "105", "110", "2A"]. Ranges keep the start's
 * zero padding ("01-03" → "01", "02", "03"). Returns an error message instead
 * when the input is invalid.
 */
export function parseRoomNumbers(input: string): { numbers: string[] } | { error: string } {
  const numbers: string[] = [];
  const parts = input.split(/[,\s]+/).filter(Boolean);
  if (parts.length === 0) return { error: "Enter at least one room number." };

  for (const part of parts) {
    const range = /^(\d+)-(\d+)$/.exec(part);
    if (range) {
      const [start, end] = [Number(range[1]), Number(range[2])];
      if (end < start) return { error: `"${part}" goes backwards.` };
      if (end - start + 1 > MAX_ROOMS_PER_ADD) return { error: `"${part}" is too many rooms at once (max ${MAX_ROOMS_PER_ADD}).` };
      for (let n = start; n <= end; n++) numbers.push(String(n).padStart(range[1].length, "0"));
    } else if (/^[A-Za-z0-9]{1,10}$/.test(part)) {
      numbers.push(part.toUpperCase());
    } else {
      return { error: `"${part}" isn't a valid room number. Use letters and digits, e.g. 101 or 12B.` };
    }
  }

  if (numbers.length > MAX_ROOMS_PER_ADD) return { error: `That's too many rooms at once (max ${MAX_ROOMS_PER_ADD}).` };
  const seen = new Set<string>();
  for (const n of numbers) {
    if (seen.has(n)) return { error: `Room ${n} is listed twice.` };
    seen.add(n);
  }
  return { numbers };
}

/** Rate plan price adjustment: -10 (%) ↔ multiplier 0.9. */
export function percentToModifier(percent: number) {
  return Math.round((1 + percent / 100) * 10_000) / 10_000;
}

export function modifierToPercent(modifier: number) {
  return Math.round((modifier - 1) * 10_000) / 100;
}

export const WEEKDAYS = [
  { value: 1, short: "Mon" },
  { value: 2, short: "Tue" },
  { value: 3, short: "Wed" },
  { value: 4, short: "Thu" },
  { value: 5, short: "Fri" },
  { value: 6, short: "Sat" },
  { value: 0, short: "Sun" },
] as const;
