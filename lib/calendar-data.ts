import "server-only";
import { db } from "@/lib/db";
import { addDays, parseIsoDate, toIsoDate, utcToday } from "@/lib/dates";

export const CALENDAR_DAYS = 14;

/**
 * Rates and availability per room type for CALENDAR_DAYS nights from `fromParam`
 * (a "YYYY-MM-DD" search param; defaults to today).
 */
export async function getCalendar(hotelId: string, fromParam: string | undefined) {
  const today = utcToday();
  const from = parseIsoDate(fromParam) ?? today;
  const days = Array.from({ length: CALENDAR_DAYS }, (_, i) => addDays(from, i));
  const to = days[days.length - 1];

  const roomTypes = await db.roomType.findMany({
    where: { hotelId },
    orderBy: { baseRate: "asc" },
    select: {
      id: true, name: true, totalUnits: true,
      dailyRates: { where: { date: { gte: from, lte: to } }, select: { date: true, price: true, unitsAvailable: true, minStay: true, closed: true } },
    },
  });

  return {
    today: toIsoDate(today),
    from: toIsoDate(from),
    prev: toIsoDate(addDays(from, -CALENDAR_DAYS)),
    next: toIsoDate(addDays(from, CALENDAR_DAYS)),
    /** Default range for the bulk form: the visible week, but never in the past. */
    formFrom: toIsoDate(from < today ? today : from),
    formTo: toIsoDate(addDays(from < today ? today : from, 6)),
    days: days.map((d) => ({ iso: toIsoDate(d), weekday: d.getUTCDay(), past: d < today })),
    roomTypes: roomTypes.map((rt) => {
      const byDate = new Map(rt.dailyRates.map((r) => [toIsoDate(r.date), r]));
      return {
        id: rt.id,
        name: rt.name,
        totalUnits: rt.totalUnits,
        nights: days.map((d) => {
          const r = byDate.get(toIsoDate(d));
          return r ? { price: Number(r.price), unitsAvailable: r.unitsAvailable, minStay: r.minStay, closed: r.closed } : null;
        }),
      };
    }),
  };
}
