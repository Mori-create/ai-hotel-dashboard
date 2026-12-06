import Link from "next/link";
import { ArrowLeft, Eye } from "lucide-react";
import { HotelStatusBadge } from "@/components/hotel-status-badge";
import { Badge } from "@/components/ui/badge";
import { getHotelAccess } from "@/lib/hotel-access";
import { HotelTabs } from "./hotel-tabs";

export const instant = false;

export default async function HotelLayout({ children, params }: LayoutProps<"/dashboard/hotels/[hotelId]">) {
  const { hotelId } = await params;
  const { hotel, canEdit } = await getHotelAccess(hotelId);

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <Link href="/dashboard" className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          All hotels
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{hotel.name}</h1>
          <HotelStatusBadge status={hotel.status} />
          {!canEdit && (
            <Badge variant="outline" className="gap-1">
              <Eye aria-hidden />
              View only
            </Badge>
          )}
        </div>
        <HotelTabs hotelId={hotel.id} />
      </div>
      {children}
    </div>
  );
}
