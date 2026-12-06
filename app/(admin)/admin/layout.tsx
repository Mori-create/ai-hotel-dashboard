import { AppHeader } from "@/components/app-header";
import { requireRole } from "@/lib/auth-guards";

export const instant = false;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("ADMIN");

  return (
    <>
      <AppHeader
        user={user}
        nav={[
          { href: "/admin", label: "Platform" },
          { href: "/dashboard", label: "Owner view" },
        ]}
      />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
    </>
  );
}
