import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth-guards";
import { getAmenityOptions, getTimeZones } from "@/lib/listing-data";
import { createHotel } from "../actions/hotel";
import { emptyHotel, HotelForm } from "../hotel-form";

export const metadata: Metadata = { title: "New hotel" };
export const instant = false;

export default async function NewHotelPage() {
  await requireRole("OWNER");
  const amenities = await getAmenityOptions();

  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          All hotels
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">List a new hotel</h1>
        <p className="text-muted-foreground">
          It starts as a draft. Add room types, rates and photos next, then submit it for review.
        </p>
      </div>
      <HotelForm action={createHotel} values={emptyHotel} amenities={amenities.hotel} timezones={getTimeZones()} submitLabel="Create hotel" />
    </div>
  );
}
