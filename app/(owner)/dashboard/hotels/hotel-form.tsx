"use client";

import { ActionForm, Checkbox, Field, NativeSelect, Textarea, type FormAction } from "@/components/forms";
import { Input } from "@/components/ui/input";
import { CURRENCIES } from "@/lib/validation/listings";

export type HotelFormValues = {
  name: string;
  description: string;
  starRating: string;
  address: string;
  city: string;
  country: string;
  latitude: string;
  longitude: string;
  timezone: string;
  currency: string;
  checkInTime: string;
  checkOutTime: string;
  amenityIds: string[];
};

export const emptyHotel: HotelFormValues = {
  name: "", description: "", starRating: "", address: "", city: "", country: "",
  latitude: "", longitude: "", timezone: "", currency: "USD", checkInTime: "15:00", checkOutTime: "11:00", amenityIds: [],
};

export function HotelForm({
  action,
  values,
  amenities,
  timezones,
  submitLabel,
  disabled,
}: {
  action: FormAction;
  values: HotelFormValues;
  amenities: { id: string; name: string }[];
  timezones: string[];
  submitLabel: string;
  disabled?: boolean;
}) {
  return (
    <ActionForm action={action} submitLabel={submitLabel} disabled={disabled} aria-label="Hotel details">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" label="Hotel name">
          <Input id="name" name="name" defaultValue={values.name} required maxLength={100} />
        </Field>
        <Field name="starRating" label="Star rating" hint="Leave empty if unrated">
          <NativeSelect id="starRating" name="starRating" defaultValue={values.starRating}>
            <option value="">Unrated</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n} star{n === 1 ? "" : "s"}</option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <Field name="description" label="Description" hint="Shown to guests on the hotel page">
        <Textarea id="description" name="description" defaultValue={values.description} rows={4} maxLength={4000} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <Field name="address" label="Street address">
          <Input id="address" name="address" defaultValue={values.address} required autoComplete="street-address" />
        </Field>
        <Field name="city" label="City">
          <Input id="city" name="city" defaultValue={values.city} required autoComplete="address-level2" />
        </Field>
        <Field name="country" label="Country code" hint="2 letters, e.g. AU">
          <Input id="country" name="country" defaultValue={values.country} required maxLength={2} className="uppercase" autoComplete="country" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="latitude" label="Latitude" hint="Optional, for the map">
          <Input id="latitude" name="latitude" defaultValue={values.latitude} inputMode="decimal" />
        </Field>
        <Field name="longitude" label="Longitude">
          <Input id="longitude" name="longitude" defaultValue={values.longitude} inputMode="decimal" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Field name="timezone" label="Time zone" className="sm:col-span-2">
          <NativeSelect id="timezone" name="timezone" defaultValue={values.timezone} required>
            <option value="" disabled>Choose…</option>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>{tz.replaceAll("_", " ")}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field name="checkInTime" label="Check-in from">
          <Input id="checkInTime" name="checkInTime" type="time" defaultValue={values.checkInTime} required />
        </Field>
        <Field name="checkOutTime" label="Check-out by">
          <Input id="checkOutTime" name="checkOutTime" type="time" defaultValue={values.checkOutTime} required />
        </Field>
      </div>

      <Field name="currency" label="Currency" hint="Rates and bookings are priced in this currency" className="sm:max-w-48">
        <NativeSelect id="currency" name="currency" defaultValue={values.currency}>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </NativeSelect>
      </Field>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Hotel amenities</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {amenities.map((a) => (
            <Checkbox key={a.id} name="amenityIds" value={a.id} defaultChecked={values.amenityIds.includes(a.id)} label={a.name} />
          ))}
        </div>
      </fieldset>
    </ActionForm>
  );
}
