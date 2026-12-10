"use client";

import { createContext, startTransition, use, useActionState, useEffect, useRef } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export type ActionState =
  | { error?: string; fieldErrors?: Record<string, string[] | undefined>; ok?: string; at?: number }
  | undefined;
export type FormAction = (prev: ActionState, data: FormData) => Promise<ActionState>;

const StateContext = createContext<ActionState>(undefined);

/**
 * A form wired to a server action. Unlike `<form action>`, it doesn't clear
 * what the user typed when validation fails (React resets uncontrolled forms
 * after an action). Pass `resetOnSuccess` for "add" forms.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "Saving…",
  submitVariant = "default",
  resetOnSuccess = false,
  disabled = false,
  confirm,
  className,
  footerClassName,
  children,
  "aria-label": ariaLabel,
}: {
  action: FormAction;
  submitLabel: string;
  pendingLabel?: string;
  submitVariant?: "default" | "outline" | "destructive" | "secondary" | "ghost";
  resetOnSuccess?: boolean;
  disabled?: boolean;
  /** Ask before submitting, e.g. for deletes. */
  confirm?: string;
  className?: string;
  footerClassName?: string;
  children?: React.ReactNode;
  "aria-label"?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resetOnSuccess && state?.ok) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={formRef}
      aria-label={ariaLabel}
      className={cn("grid gap-4", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <StateContext value={state}>
        <fieldset disabled={disabled} className="contents">
          {children}
        </fieldset>
      </StateContext>
      <div className={cn("flex flex-wrap items-center gap-3", footerClassName)}>
        {!disabled && (
          <Button type="submit" variant={submitVariant} disabled={pending}>
            {pending ? pendingLabel : submitLabel}
          </Button>
        )}
        {state?.error && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-1.5 text-sm text-destructive">
            {state.error}
          </p>
        )}
        {state?.ok && !pending && (
          <p role="status" className="text-sm text-muted-foreground">
            {state.ok}
          </p>
        )}
      </div>
    </form>
  );
}

/**
 * Label + control + this field's validation error. Give the control `id={name}`,
 * or pass `htmlFor` when several forms on a page share field names.
 */
export function Field({
  name,
  label,
  hint,
  htmlFor = name,
  className,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const errors = use(StateContext)?.fieldErrors?.[name];
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !errors && <p className="text-xs text-muted-foreground">{hint}</p>}
      {errors && <p className="text-sm text-destructive">{errors[0]}</p>}
    </div>
  );
}

/** An error for a group of controls (checkbox lists) that has no single input. */
export function FieldError({ name }: { name: string }) {
  const errors = use(StateContext)?.fieldErrors?.[name];
  return errors ? <p className="text-sm text-destructive">{errors[0]}</p> : null;
}

const controlClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-sm dark:bg-input/30";

export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(controlClass, "h-8 pr-1", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(controlClass, "min-h-20 py-1.5", className)} {...props} />;
}

export function Checkbox({ label, className, ...props }: React.ComponentProps<"input"> & { label: React.ReactNode }) {
  return (
    <label className={cn("flex items-center gap-2 text-sm", className)}>
      <input type="checkbox" className="size-4 accent-primary" {...props} />
      {label}
    </label>
  );
}
