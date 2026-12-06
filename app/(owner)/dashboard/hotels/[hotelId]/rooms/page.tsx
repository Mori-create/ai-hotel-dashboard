import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, Plus, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { getHotelAccess } from "@/lib/hotel-access";

export const metadata: Metadata = { title: "Rooms & rates" };
export const instant = false;

export default async function RoomTypesPage({ params }: PageProps<"/dashboard/hotels/[hotelId]/rooms">) {
  const { hotelId } = await params;
  const { hotel, canEdit } = await getHotelAccess(hotelId);

  const roomTypes = await db.roomType.findMany({
    where: { hotelId },
    orderBy: { baseRate: "asc" },
    select: {
      id: true, name: true, bedConfig: true, maxGuests: true, sizeSqm: true, baseRate: true, totalUnits: true,
      ratePlans: { where: { active: true }, select: { name: true }, orderBy: { name: "asc" } },
    },
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground">
          {roomTypes.length === 0
            ? "No room types yet. Add one to start selling rooms."
            : `${roomTypes.length} room type${roomTypes.length === 1 ? "" : "s"}, ${roomTypes.reduce((n, r) => n + r.totalUnits, 0)} rooms.`}
        </p>
        {canEdit && (
          <Link href={`/dashboard/hotels/${hotelId}/rooms/new`} className={buttonVariants()}>
            <Plus aria-hidden />
            Add room type
          </Link>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {roomTypes.map((rt) => (
          <Link key={rt.id} href={`/dashboard/hotels/${hotelId}/rooms/${rt.id}`} className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <Card className="h-full transition-colors hover:bg-muted/40">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle>{rt.name}</CardTitle>
                  <span className="text-sm whitespace-nowrap">
                    <span className="font-medium tabular-nums">{formatMoney(Number(rt.baseRate), hotel.currency)}</span>
                    <span className="text-muted-foreground"> base</span>
                  </span>
                </div>
                <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1"><BedDouble className="size-3.5" aria-hidden />{rt.bedConfig}</span>
                  <span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden />Up to {rt.maxGuests}</span>
                  {rt.sizeSqm && <span>{rt.sizeSqm} m²</span>}
                  <span className={rt.totalUnits === 0 ? "text-destructive" : undefined}>
                    {rt.totalUnits} room{rt.totalUnits === 1 ? "" : "s"}
                  </span>
                </CardDescription>
                <p className="text-sm text-muted-foreground">
                  Rate plans: {rt.ratePlans.length > 0 ? rt.ratePlans.map((p) => p.name).join(", ") : "none bookable"}
                </p>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
