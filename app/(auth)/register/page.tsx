import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { registerAction } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>List your hotel</CardTitle>
        <CardDescription>Create an owner account to add properties and take bookings.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<div className="h-72" aria-hidden />}>
        <AuthForm
          action={registerAction}
          submitLabel="Create account"
          fields={[
            { name: "name", label: "Full name", type: "text", autoComplete: "name" },
            { name: "email", label: "Email", type: "email", autoComplete: "email" },
            { name: "password", label: "Password (8+ characters)", type: "password", autoComplete: "new-password" },
          ]}
          footer={{ text: "Already have an account?", href: "/login", link: "Log in" }}
        />
        </Suspense>
      </CardContent>
    </Card>
  );
}
