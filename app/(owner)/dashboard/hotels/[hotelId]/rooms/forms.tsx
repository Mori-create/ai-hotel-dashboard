"use client";

import { ActionForm, Checkbox, Field, NativeSelect, Textarea, type FormAction } from "@/components/forms";
import { Input } from "@/components/ui/input";
import { MEAL_PLANS } from "@/lib/validation/listings";

export type RoomTypeValues = {
  name: string;
  description: string;
  maxGuests: string;
  bedConfig: string;
  sizeSqm: string;
  baseRate: string;
  minRate: string;
  maxRate: string;
  amenityIds: string[];
};

export function RoomTypeForm({
  action,
  values,
  amenities,
  currency,
  isNew,
  disabled,
}: {
  action: FormAction;
  values: RoomTypeValues;
  amenities: { id: string; name: string }[];
  currency: string;
  isNew?: boolean;
  disabled?: boolean;
}) {
  return (
    <ActionForm action={action} submitLabel={isNew ? "Create room type" : "Save room type"} disabled={disabled} aria-label="Room type details">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" label="Name" hint="e.g. Deluxe King, Family Suite">
          <Input id="name" name="name" defaultValue={values.name} required maxLength={80} />
        </Field>
        <Field name="bedConfig" label="Beds" hint="e.g. 1 King, 2 Queen">
          <Input id="bedConfig" name="bedConfig" defaultValue={values.bedConfig} required maxLength={80} />
        </Field>
      </div>
      <Field name="description" label="Description">
        <Textarea id="description" name="description" defaultValue={values.description} rows={3} maxLength={2000} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="maxGuests" label="Max guests">
          <Input id="maxGuests" name="maxGuests" type="number" min={1} max={20} defaultValue={values.maxGuests} required />
        </Field>
        <Field name="sizeSqm" label="Size (m²)" hint="Optional">
          <Input id="sizeSqm" name="sizeSqm" type="number" min={1} max={2000} defaultValue={values.sizeSqm} />
        </Field>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Nightly rates ({currency})</legend>
        <p className="text-xs text-muted-foreground">
          The base rate is the default price for new nights. Suggested prices (step 7) stay between the minimum and maximum.
          {!isNew && " Changing the base rate doesn't reprice nights already on the calendar; use the calendar for that."}
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field name="minRate" label="Minimum">
            <Input id="minRate" name="minRate" type="number" min={0} step="0.01" defaultValue={values.minRate} required />
          </Field>
          <Field name="baseRate" label="Base rate">
            <Input id="baseRate" name="baseRate" type="number" min={0} step="0.01" defaultValue={values.baseRate} required />
          </Field>
          <Field name="maxRate" label="Maximum">
            <Input id="maxRate" name="maxRate" type="number" min={0} step="0.01" defaultValue={values.maxRate} required />
          </Field>
        </div>
      </fieldset>
      {isNew && (
        <Field name="roomNumbers" label="Room numbers" hint="Optional. Ranges and lists both work, e.g. 301-310, 315. You can add more later.">
          <Input id="roomNumbers" name="roomNumbers" placeholder="301-310" />
        </Field>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Room amenities</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {amenities.map((a) => (
            <Checkbox key={a.id} name="amenityIds" value={a.id} defaultChecked={values.amenityIds.includes(a.id)} label={a.name} />
          ))}
        </div>
      </fieldset>
    </ActionForm>
  );
}

export type RatePlanValues = {
  name: string;
  description: string;
  refundable: boolean;
  cancellationDays: string;
  mealPlan: string;
  adjustmentPercent: string;
  active: boolean;
};

export const newRatePlan: RatePlanValues = {
  name: "", description: "", refundable: true, cancellationDays: "2", mealPlan: "ROOM_ONLY", adjustmentPercent: "0", active: true,
};

/** Field ids are prefixed so several rate plan forms can share a page. */
export function RatePlanForm({
  action,
  values,
  idPrefix,
  submitLabel,
  resetOnSuccess,
  disabled,
}: {
  action: FormAction;
  values: RatePlanValues;
  idPrefix: string;
  submitLabel: string;
  resetOnSuccess?: boolean;
  disabled?: boolean;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <ActionForm action={action} submitLabel={submitLabel} resetOnSuccess={resetOnSuccess} disabled={disabled} submitVariant="outline" aria-label={submitLabel === "Add rate plan" ? "New rate plan" : `Rate plan ${values.name}`}>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <Field name="name" htmlFor={id("name")} label="Name">
          <Input id={id("name")} name="name" defaultValue={values.name} required maxLength={60} placeholder="e.g. Non-refundable" />
        </Field>
        <Field name="mealPlan" htmlFor={id("mealPlan")} label="Meals">
          <NativeSelect id={id("mealPlan")} name="mealPlan" defaultValue={values.mealPlan}>
            {Object.entries(MEAL_PLANS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field name="adjustmentPercent" htmlFor={id("adjustmentPercent")} label="Price vs. calendar (%)" hint="-10 = 10% cheaper">
          <Input id={id("adjustmentPercent")} name="adjustmentPercent" type="number" step="0.01" min={-90} max={200} defaultValue={values.adjustmentPercent} required />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field name="description" htmlFor={id("description")} label="Description" hint="Optional, shown to guests">
          <Input id={id("description")} name="description" defaultValue={values.description} maxLength={500} />
        </Field>
        <Field name="cancellationDays" htmlFor={id("cancellationDays")} label="Free cancellation (days before)" hint="Empty = no free cancellation">
          <Input id={id("cancellationDays")} name="cancellationDays" type="number" min={0} max={365} defaultValue={values.cancellationDays} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-6">
        <Checkbox name="refundable" defaultChecked={values.refundable} label="Refundable" />
        <Checkbox name="active" defaultChecked={values.active} label="Bookable" />
      </div>
    </ActionForm>
  );
}
