import { AppHeader } from "@/components/app-header";
import { requireRole } from "@/lib/auth-guards";

export const instant = false;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("OWNER", "STAFF", "ADMIN");

  return (
    <>
      <AppHeader
        user={user}
        nav={[
          { href: "/dashboard", label: "Overview" },
          ...(user.role === "ADMIN" ? [{ href: "/admin", label: "Admin" }] : []),
        ]}
      />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
    </>
  );
}
