"use client";

import { ActionForm, Field, NativeSelect, Textarea, type FormAction } from "@/components/forms";
import { Input } from "@/components/ui/input";
import { MEAL_PLANS } from "@/lib/validation/listings";
import { MAX_ROOMS_PER_BOOKING } from "@/lib/validation/bookings";

type RoomTypeOption = {
  id: string;
  name: string;
  maxGuests: number;
  ratePlans: { id: string; name: string; refundable: boolean; mealPlan: keyof typeof MEAL_PLANS }[];
};

export function NewBookingForm({
  action,
  roomTypes,
  today,
  tomorrow,
}: {
  action: FormAction;
  roomTypes: RoomTypeOption[];
  today: string;
  tomorrow: string;
}) {
  return (
    <ActionForm action={action} submitLabel="Create booking" pendingLabel="Booking…" aria-label="New booking">
      <fieldset className="grid gap-4">
        <legend className="mb-1 font-medium">Stay</legend>
        <Field name="ratePlanId" label="Room and rate">
          <NativeSelect id="ratePlanId" name="ratePlanId" required defaultValue="">
            <option value="" disabled>Choose…</option>
            {roomTypes.map((rt) => (
              <optgroup key={rt.id} label={`${rt.name} (up to ${rt.maxGuests} guests)`}>
                {rt.ratePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {rt.name}: {p.name} · {MEAL_PLANS[p.mealPlan]}{p.refundable ? "" : " · non-refundable"}
                  </option>
                ))}
              </optgroup>
            ))}
          </NativeSelect>
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field name="checkIn" label="Check-in">
            <Input id="checkIn" name="checkIn" type="date" min={today} defaultValue={today} required />
          </Field>
          <Field name="checkOut" label="Check-out">
            <Input id="checkOut" name="checkOut" type="date" min={tomorrow} defaultValue={tomorrow} required />
          </Field>
          <Field name="rooms" label="Rooms">
            <Input id="rooms" name="rooms" type="number" min={1} max={MAX_ROOMS_PER_BOOKING} defaultValue={1} required />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field name="adults" label="Adults">
            <Input id="adults" name="adults" type="number" min={1} max={50} defaultValue={2} required />
          </Field>
          <Field name="children" label="Children">
            <Input id="children" name="children" type="number" min={0} max={50} defaultValue={0} required />
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-1 font-medium">Guest</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="firstName" label="First name">
            <Input id="firstName" name="firstName" required maxLength={80} autoComplete="off" />
          </Field>
          <Field name="lastName" label="Last name">
            <Input id="lastName" name="lastName" required maxLength={80} autoComplete="off" />
          </Field>
          <Field name="email" label="Email">
            <Input id="email" name="email" type="email" required maxLength={200} autoComplete="off" />
          </Field>
          <Field name="phone" label="Phone" hint="Optional">
            <Input id="phone" name="phone" type="tel" maxLength={40} autoComplete="off" />
          </Field>
          <Field name="country" label="Country code" hint="Optional, e.g. AU">
            <Input id="country" name="country" maxLength={2} className="w-24 uppercase" autoComplete="off" />
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-1 font-medium">Booking</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="source" label="Source">
            <NativeSelect id="source" name="source" defaultValue="DIRECT">
              <option value="DIRECT">Direct (phone, email, website)</option>
              <option value="WALK_IN">Walk-in</option>
              <option value="OTA">Online travel agency</option>
            </NativeSelect>
          </Field>
          <Field name="status" label="Status">
            <NativeSelect id="status" name="status" defaultValue="CONFIRMED">
              <option value="CONFIRMED">Confirmed</option>
              <option value="PENDING">Pending (not yet confirmed)</option>
            </NativeSelect>
          </Field>
        </div>
        <Field name="specialRequests" label="Special requests" hint="Optional">
          <Textarea id="specialRequests" name="specialRequests" rows={2} maxLength={1000} />
        </Field>
      </fieldset>

      <p className="text-sm text-muted-foreground">
        The price comes from the calendar for each night, adjusted by the rate plan. Rooms are taken off the calendar straight away.
      </p>
    </ActionForm>
  );
}
