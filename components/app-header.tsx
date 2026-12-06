import Link from "next/link";
import { Hotel, LogOut } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type NavItem = { href: string; label: string };

export function AppHeader({
  user,
  nav,
}: {
  user: { name?: string | null; email?: string | null; role: string };
  nav: NavItem[];
}) {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Hotel className="size-5" aria-hidden />
          Hotel Dashboard
        </Link>
        <nav className="flex items-center gap-4 text-sm text-muted-foreground">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="hover:text-foreground">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span className="hidden sm:inline">{user.name ?? user.email}</span>
          <Badge variant="secondary">{user.role.toLowerCase()}</Badge>
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut aria-hidden />
              Sign out
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
