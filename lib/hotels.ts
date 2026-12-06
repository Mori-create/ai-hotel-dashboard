import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { Role } from "@/lib/generated/prisma/enums";

/** Hotels a user may see: admins see all, everyone else sees hotels they're a member of. */
export function hotelAccessWhere(user: { id: string; role: Role }): Prisma.HotelWhereInput {
  return user.role === "ADMIN" ? {} : { members: { some: { userId: user.id } } };
}

/** Summary cards for the dashboard home. */
export async function getHotelSummaries(user: { id: string; role: Role }) {
  const hotels = await db.hotel.findMany({
    where: hotelAccessWhere(user),
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, city: true, country: true, status: true, starRating: true,
      _count: { select: { rooms: true } },
      images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 1, select: { url: true, alt: true } },
    },
  });
  const ids = hotels.map((h) => h.id);

  const today = new Date();
  const todayDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const in30 = new Date(todayDate.getTime() + 30 * 86_400_000);

  const [ratings, upcoming] = await Promise.all([
    db.review.groupBy({ by: ["hotelId"], where: { hotelId: { in: ids } }, _avg: { rating: true }, _count: { _all: true } }),
    db.booking.groupBy({
      by: ["hotelId"],
      where: { hotelId: { in: ids }, checkIn: { gte: todayDate, lt: in30 }, status: { in: ["CONFIRMED", "PENDING"] } },
      _count: { _all: true },
    }),
  ]);
  const ratingBy = new Map(ratings.map((r) => [r.hotelId, r]));
  const upcomingBy = new Map(upcoming.map((u) => [u.hotelId, u._count._all]));

  return hotels.map(({ images, ...h }) => ({
    ...h,
    cover: images[0] ?? null,
    rooms: h._count.rooms,
    avgRating: ratingBy.get(h.id)?._avg.rating ?? null,
    reviewCount: ratingBy.get(h.id)?._count._all ?? 0,
    arrivalsNext30: upcomingBy.get(h.id) ?? 0,
  }));
}
