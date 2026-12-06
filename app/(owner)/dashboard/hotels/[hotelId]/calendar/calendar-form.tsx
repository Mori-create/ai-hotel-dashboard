"use client";

import { ActionForm, Checkbox, Field, FieldError, type FormAction } from "@/components/forms";
import { Input } from "@/components/ui/input";
import { WEEKDAYS } from "@/lib/listings";

export function CalendarForm({
  action,
  roomTypes,
  from,
  to,
  minDate,
  currency,
}: {
  action: FormAction;
  roomTypes: { id: string; name: string }[];
  from: string;
  to: string;
  minDate: string;
  currency: string;
}) {
  return (
    <ActionForm action={action} submitLabel="Apply changes" pendingLabel="Applying…" aria-label="Bulk edit rates">
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Room types</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {roomTypes.map((rt) => (
            <Checkbox key={rt.id} name="roomTypeIds" value={rt.id} defaultChecked label={rt.name} />
          ))}
        </div>
        <FieldError name="roomTypeIds" />
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="from" label="From">
          <Input id="from" name="from" type="date" min={minDate} defaultValue={from} required />
        </Field>
        <Field name="to" label="To (inclusive)">
          <Input id="to" name="to" type="date" min={minDate} defaultValue={to} required />
        </Field>
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">On these days</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {WEEKDAYS.map((d) => (
            <Checkbox key={d.value} name="weekdays" value={d.value} defaultChecked label={d.short} />
          ))}
        </div>
        <FieldError name="weekdays" />
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="price" label={`Price per night (${currency})`} hint="Leave empty to keep current prices">
          <Input id="price" name="price" type="number" min={0} step="0.01" />
        </Field>
        <Field name="minStay" label="Minimum stay (nights)" hint="Leave empty to keep">
          <Input id="minStay" name="minStay" type="number" min={1} max={30} />
        </Field>
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Availability</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {[
            { value: "keep", label: "No change" },
            { value: "open", label: "Open for sale" },
            { value: "close", label: "Close (stop sell)" },
          ].map((o) => (
            <label key={o.value} className="flex items-center gap-2">
              <input type="radio" name="availability" value={o.value} defaultChecked={o.value === "keep"} className="size-4 accent-primary" />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
    </ActionForm>
  );
}
