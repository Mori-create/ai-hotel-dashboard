import "server-only";
import { db } from "@/lib/db";

/** Amenities grouped for the hotel and room type forms. */
export async function getAmenityOptions() {
  const all = await db.amenity.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }], select: { id: true, name: true, category: true } });
  return {
    hotel: all.filter((a) => a.category !== "room"),
    room: all.filter((a) => a.category === "room"),
  };
}

export function getTimeZones() {
  return Intl.supportedValuesOf("timeZone");
}
