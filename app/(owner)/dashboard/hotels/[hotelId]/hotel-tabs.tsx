"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

export function HotelTabs({ hotelId }: { hotelId: string }) {
  const pathname = usePathname();
  const base = `/dashboard/hotels/${hotelId}`;
  const tabs = [
    { href: base, label: "Profile", active: pathname === base },
    { href: `${base}/bookings`, label: "Bookings", active: pathname.startsWith(`${base}/bookings`) },
    { href: `${base}/rooms`, label: "Rooms & rates", active: pathname.startsWith(`${base}/rooms`) },
    { href: `${base}/calendar`, label: "Calendar", active: pathname.startsWith(`${base}/calendar`) },
    { href: `${base}/photos`, label: "Photos", active: pathname.startsWith(`${base}/photos`) },
  ];

  return (
    <nav aria-label="Hotel sections" className="flex gap-1 overflow-x-auto border-b">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors",
            t.active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
