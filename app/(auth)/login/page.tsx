import type { Metadata } from "next";
import { Suspense } from "react";
import { googleEnabled } from "@/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { googleSignInAction, loginAction } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Log in</CardTitle>
        <CardDescription>Manage your hotels, bookings and reviews.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {googleEnabled && (
          <>
            <form action={googleSignInAction}>
              <Button type="submit" variant="outline" size="lg" className="w-full">
                Continue with Google
              </Button>
            </form>
            <Separator />
          </>
        )}
        {/* The form reads ?callbackUrl, so it renders at request time. */}
        <Suspense fallback={<div className="h-56" aria-hidden />}>
          <AuthForm
            action={loginAction}
            submitLabel="Log in"
            fields={[
              { name: "email", label: "Email", type: "email", autoComplete: "email" },
              { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
            ]}
            footer={{ text: "New hotel owner?", href: "/register", link: "Create an account" }}
          />
        </Suspense>
      </CardContent>
    </Card>
  );
}
