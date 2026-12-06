import { Suspense } from "react";
import Link from "next/link";
import { Hotel } from "lucide-react";
import { auth } from "@/auth";
import { buttonVariants } from "@/components/ui/button";
import { homeFor } from "@/lib/roles";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 text-center">
      <Hotel className="size-10" aria-hidden />
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Hotel Dashboard</h1>
        <p className="max-w-md text-muted-foreground">
          List your properties, manage bookings and rates, and see how your hotels are doing.
        </p>
      </div>
      <Suspense fallback={<div className="h-9" aria-hidden />}>
        <SessionActions />
      </Suspense>
    </main>
  );
}

// Session-dependent, so it streams in at request time while the rest is static.
async function SessionActions() {
  const user = (await auth())?.user;

  if (!user) {
    return (
      <div className="flex gap-3">
        <Link href="/login" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Log in
        </Link>
        <Link href="/register" className={buttonVariants({ size: "lg" })}>
          List your hotel
        </Link>
      </div>
    );
  }

  const home = homeFor(user.role);
  if (home === "/") {
    return (
      <p className="text-sm text-muted-foreground">
        Signed in as {user.email}. Guest booking pages are coming in a later step.
      </p>
    );
  }

  return (
    <Link href={home} className={buttonVariants({ size: "lg" })}>
      Go to dashboard
    </Link>
  );
}
