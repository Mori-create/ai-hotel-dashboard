import type { Metadata } from "next";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth-guards";
import type { Role } from "@/lib/generated/prisma/enums";
import { getPlatformStats } from "@/lib/platform-stats";

export const metadata: Metadata = { title: "Admin" };
// Per-user page rendered at request time; there is no useful static shell.
export const instant = false;

const roles: Role[] = ["ADMIN", "OWNER", "STAFF", "GUEST"];
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default async function AdminPage() {
  // Check here too: layouts and pages render in parallel, so the layout's
  // check alone doesn't stop this page's queries from running.
  await requireRole("ADMIN");

  const { usersByRole, hotelsByStatus, bookings12m, gmv12m, reviewCount } = await getPlatformStats();

  const platform = [
    { label: "Live hotels", value: String(hotelsByStatus.ACTIVE ?? 0) },
    { label: "Awaiting approval", value: String(hotelsByStatus.PENDING_REVIEW ?? 0) },
    { label: "Bookings, last 12 months", value: bookings12m.toLocaleString("en-US") },
    { label: "Booking value (GMV), 12 months", value: usd.format(gmv12m) },
    { label: "Reviews", value: reviewCount.toLocaleString("en-US") },
  ];

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Platform</h1>
        <p className="text-muted-foreground">Totals across all hotels. Approval queue and management tools arrive in step 8.</p>
      </div>

      <section className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Business</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {platform.map((s) => (
            <Card key={s.label}>
              <CardHeader>
                <CardDescription>{s.label}</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{s.value}</CardTitle>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Users by role</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map((role) => (
            <Card key={role}>
              <CardHeader>
                <CardDescription className="capitalize">{role.toLowerCase()}s</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{(usersByRole[role] ?? 0).toLocaleString("en-US")}</CardTitle>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
