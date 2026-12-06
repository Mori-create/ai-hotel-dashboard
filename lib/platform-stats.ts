import "server-only";
import { db } from "@/lib/db";

/** Platform-wide totals for the admin overview. */
export async function getPlatformStats() {
  const yearAgo = new Date(Date.now() - 365 * 86_400_000);
  const notCancelledLastYear = { createdAt: { gte: yearAgo }, status: { not: "CANCELLED" as const } };

  const [userCounts, hotelCounts, bookings12m, gmv12m, reviewCount] = await Promise.all([
    db.user.groupBy({ by: ["role"], _count: { _all: true } }),
    db.hotel.groupBy({ by: ["status"], _count: { _all: true } }),
    db.booking.count({ where: notCancelledLastYear }),
    db.booking.aggregate({ where: notCancelledLastYear, _sum: { totalAmount: true } }),
    db.review.count(),
  ]);

  return {
    usersByRole: Object.fromEntries(userCounts.map((c) => [c.role, c._count._all])) as Record<string, number>,
    hotelsByStatus: Object.fromEntries(hotelCounts.map((c) => [c.status, c._count._all])) as Record<string, number>,
    bookings12m,
    gmv12m: Number(gmv12m._sum.totalAmount ?? 0),
    reviewCount,
  };
}
