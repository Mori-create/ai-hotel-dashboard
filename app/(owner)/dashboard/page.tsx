import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { MapPin, Plus, Star } from "lucide-react";
import { HotelStatusBadge } from "@/components/hotel-status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth-guards";
import { getHotelSummaries } from "@/lib/hotels";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false;

export default async function DashboardPage() {
  const user = await requireRole("OWNER", "STAFF", "ADMIN");
  const hotels = await getHotelSummaries(user);
  const canCreate = user.role === "OWNER";

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Welcome{user.name ? `, ${user.name.split(" ")[0]}` : ""}
          </h1>
          <p className="text-muted-foreground">
            {hotels.length === 0
              ? canCreate
                ? "You don't have any hotels yet. List your first one to get started."
                : "You don't have any hotels yet."
              : `${user.role === "ADMIN" ? "All hotels on the platform" : "Your hotels"}. Open one to manage its rooms, rates and photos.`}
          </p>
        </div>
        {canCreate && (
          <Link href="/dashboard/hotels/new" className={buttonVariants()}>
            <Plus aria-hidden />
            List a hotel
          </Link>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {hotels.map((h) => (
          <Link key={h.id} href={`/dashboard/hotels/${h.id}`} className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <Card className="h-full transition-colors hover:bg-muted/40">
              {h.cover && (
                <div className="relative aspect-[16/9] bg-muted">
                  <Image src={h.cover.url} alt={h.cover.alt ?? ""} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
                </div>
              )}
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle>{h.name}</CardTitle>
                  <HotelStatusBadge status={h.status} />
                </div>
                <CardDescription className="flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden />
                  {h.city}, {h.country}
                  {h.starRating ? <span className="ml-1">· {h.starRating}★ hotel</span> : null}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Rooms</dt>
                    <dd className="text-lg font-medium tabular-nums">{h.rooms}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Arrivals, 30d</dt>
                    <dd className="text-lg font-medium tabular-nums">{h.arrivalsNext30}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Rating</dt>
                    <dd className="flex items-center gap-1 text-lg font-medium tabular-nums">
                      {h.avgRating ? (
                        <>
                          {h.avgRating.toFixed(1)}
                          <Star className="size-3.5 fill-current" aria-hidden />
                          <span className="text-xs font-normal text-muted-foreground">({h.reviewCount})</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
