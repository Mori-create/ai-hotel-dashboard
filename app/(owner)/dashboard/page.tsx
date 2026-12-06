import type { Metadata } from "next";
import { MapPin, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth-guards";
import { getHotelSummaries } from "@/lib/hotels";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false;

const statusLabel: Record<string, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  ACTIVE: { label: "Live", variant: "default" },
  PENDING_REVIEW: { label: "Awaiting approval", variant: "secondary" },
  DRAFT: { label: "Draft", variant: "outline" },
  SUSPENDED: { label: "Suspended", variant: "destructive" },
};

export default async function DashboardPage() {
  const user = await requireRole("OWNER", "STAFF", "ADMIN");
  const hotels = await getHotelSummaries(user);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome{user.name ? `, ${user.name.split(" ")[0]}` : ""}
        </h1>
        <p className="text-muted-foreground">
          {hotels.length === 0
            ? "You don't have any hotels yet. Listing management arrives in step 3."
            : `${user.role === "ADMIN" ? "All hotels on the platform" : "Your hotels"}. Detailed pages arrive in the next steps.`}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {hotels.map((h) => {
          const status = statusLabel[h.status];
          return (
            <Card key={h.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle>{h.name}</CardTitle>
                  <Badge variant={status.variant}>{status.label}</Badge>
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
          );
        })}
      </div>
    </div>
  );
}
