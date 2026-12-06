import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCalendar } from "@/lib/calendar-data";
import { formatMoney } from "@/lib/format";
import { getHotelAccess } from "@/lib/hotel-access";
import { updateCalendar } from "../../actions/calendar";
import { CalendarForm } from "./calendar-form";

export const metadata: Metadata = { title: "Calendar" };
export const instant = false;

const dayLabel = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const dateLabel = new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "UTC" });
const fullLabel = new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function CalendarPage({ params, searchParams }: PageProps<"/dashboard/hotels/[hotelId]/calendar">) {
  const { hotelId } = await params;
  const { from: fromParam } = await searchParams;
  const { hotel, canEdit } = await getHotelAccess(hotelId);
  const cal = await getCalendar(hotelId, typeof fromParam === "string" ? fromParam : undefined);
  const href = (from: string) => `/dashboard/hotels/${hotelId}/calendar?from=${from}`;

  if (cal.roomTypes.length === 0) {
    return (
      <p className="text-muted-foreground">
        Add a room type on the{" "}
        <Link href={`/dashboard/hotels/${hotelId}/rooms`} className="underline underline-offset-4">Rooms &amp; rates</Link>{" "}
        tab first.
      </p>
    );
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Price per night, and rooms left to sell. Prices are in {hotel.currency}.
        </p>
        <div className="flex items-center gap-1">
          <Link href={href(cal.prev)} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label="Previous two weeks">
            <ChevronLeft aria-hidden />
          </Link>
          <Link href={href(cal.today)} className={buttonVariants({ variant: "outline", size: "sm" })}>Today</Link>
          <Link href={href(cal.next)} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label="Next two weeks">
            <ChevronRight aria-hidden />
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl ring-1 ring-foreground/10">
        <table className="w-full border-collapse text-sm" aria-label="Rates and availability">
          <thead>
            <tr className="bg-muted/50">
              <th scope="col" className="sticky left-0 z-10 min-w-40 bg-muted px-3 py-2 text-left font-medium">Room type</th>
              {cal.days.map((d) => (
                <th
                  key={d.iso}
                  scope="col"
                  className={cn("min-w-20 px-2 py-2 text-center font-normal", (d.weekday === 5 || d.weekday === 6) && "bg-muted", d.iso === cal.today && "text-primary")}
                >
                  <div className="text-xs text-muted-foreground">{dayLabel.format(new Date(d.iso))}</div>
                  <div className="font-medium">{dateLabel.format(new Date(d.iso))}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cal.roomTypes.map((rt) => (
              <tr key={rt.id} className="border-t">
                <th scope="row" className="sticky left-0 z-10 bg-background px-3 py-2 text-left font-medium">
                  {rt.name}
                  <div className="text-xs font-normal text-muted-foreground">{rt.totalUnits} rooms</div>
                </th>
                {rt.nights.map((n, i) => {
                  const d = cal.days[i];
                  const label = `${rt.name}, ${fullLabel.format(new Date(d.iso))}: ${
                    !n ? "no rate published" : `${formatMoney(n.price, hotel.currency)}, ${n.unitsAvailable} left${n.closed ? ", closed" : ""}${n.minStay > 1 ? `, minimum ${n.minStay} nights` : ""}`
                  }`;
                  return (
                    <td
                      key={d.iso}
                      aria-label={label}
                      title={label}
                      className={cn(
                        "border-l px-2 py-2 text-center tabular-nums",
                        d.past && "opacity-50",
                        n?.closed && "bg-destructive/10 text-destructive",
                        n && !n.closed && n.unitsAvailable === 0 && "bg-muted",
                      )}
                    >
                      {n ? (
                        <>
                          <div className={cn("font-medium", n.closed && "line-through")}>{formatMoney(n.price, hotel.currency)}</div>
                          <div className="text-xs text-muted-foreground">{n.closed ? "closed" : `${n.unitsAvailable} left`}</div>
                          {n.minStay > 1 && <div className="text-xs text-muted-foreground">min {n.minStay}</div>}
                        </>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle>Bulk edit</CardTitle>
          </CardHeader>
          <CardContent>
            <CalendarForm
              action={updateCalendar.bind(null, hotelId)}
              roomTypes={cal.roomTypes.map((rt) => ({ id: rt.id, name: rt.name }))}
              from={cal.formFrom}
              to={cal.formTo}
              minDate={cal.today}
              currency={hotel.currency}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
