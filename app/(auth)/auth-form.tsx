"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "./actions";

type Field = { name: string; label: string; type: string; autoComplete: string };

export function AuthForm({
  action,
  fields,
  submitLabel,
  footer,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  fields: Field[];
  submitLabel: string;
  footer: { text: string; href: string; link: string };
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  // Set by the proxy when it bounces a signed-out visitor; validated server-side.
  const callbackUrl = useSearchParams().get("callbackUrl");

  return (
    <form action={formAction} className="grid gap-4">
      {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
      {fields.map((f) => {
        const errors = state?.fieldErrors?.[f.name];
        return (
          <div key={f.name} className="grid gap-1.5">
            <Label htmlFor={f.name}>{f.label}</Label>
            <Input
              id={f.name}
              name={f.name}
              type={f.type}
              autoComplete={f.autoComplete}
              aria-invalid={errors ? true : undefined}
              required
            />
            {errors && <p className="text-sm text-destructive">{errors[0]}</p>}
          </div>
        );
      })}
      {state?.error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Please wait…" : submitLabel}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {footer.text}{" "}
        <Link href={footer.href} className="font-medium text-foreground underline underline-offset-4">
          {footer.link}
        </Link>
      </p>
    </form>
  );
}
