'use client';

import { useState, useTransition } from 'react';
import { useForm, type Resolver } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { strings } from '@/lib/strings';
import type { VehicleRow } from '@/lib/db';

import { createVehicle, updateVehicle } from '../actions';
import { vehicleSchema, type VehicleFieldErrors, type VehicleInput } from '../schema';

/**
 * Create and edit a vehicle.
 *
 * Change 002-vehicles-documents-detail / T9. Spec FR-07, FR-08, FR-10.
 *
 * One form for both, because the fields are the same and a second copy is a
 * second place for them to drift. `vehicle` decides which action it posts to.
 *
 * CLAUDE.md rule 4: the schema below is the same module the server action
 * parses with. The browser copy is a courtesy — it catches a typo without a
 * round trip — and the server copy is the one that decides.
 *
 * Status is not here. Triggers own it (CLAUDE.md rule 3); the one transition a
 * person makes is deactivation, which is its own control on the detail page.
 */

/**
 * The form holds strings, because HTML inputs hold strings.
 *
 * Typing the form as the schema's OUTPUT would be a lie that TypeScript then
 * has to be argued out of at every field: the schema coerces '2021' to 2021
 * and '' to undefined, and none of that has happened yet while someone is
 * still typing. Keeping the form on the input side and parsing at submit means
 * the coercion happens in exactly one place, and it is the same place the
 * server action parses.
 */
type VehicleFormValues = Record<keyof VehicleInput, string>;

const EMPTY: VehicleFormValues = {
  registration_no: '',
  make: '',
  model: '',
  year: '',
  vin: '',
  engine_no: '',
  vehicle_type: '',
  fuel_type: '',
  tank_capacity_l: '',
  purchase_date: '',
  current_odometer_km: '',
  notes: '',
};

function text(value: string | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/**
 * Validate with the shared schema, and report the first message per field.
 *
 * A hand-written resolver rather than a library adapter: the adapters type the
 * form by the schema's output, and this schema's output is not what the inputs
 * hold. Thirteen lines is a smaller price than a form fighting its own types.
 */
const resolver: Resolver<VehicleFormValues> = (values) => {
  const parsed = vehicleSchema.safeParse(values);
  if (parsed.success) return { values, errors: {} };

  const errors: Record<string, { type: string; message: string }> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in errors)) {
      errors[key] = { type: issue.code, message: issue.message };
    }
  }

  return { values: {}, errors };
};

interface VehicleFormProps {
  /** Absent when creating. */
  vehicle?: VehicleRow;
  /** Values already in use across the fleet, offered as suggestions. */
  typeSuggestions: string[];
  fuelSuggestions: string[];
}

export function VehicleForm({
  vehicle,
  typeSuggestions,
  fuelSuggestions,
}: VehicleFormProps) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>(undefined);

  const form = useForm<VehicleFormValues>({
    resolver,
    defaultValues:
      vehicle === undefined
        ? EMPTY
        : {
            registration_no: text(vehicle.registration_no),
            make: text(vehicle.make),
            model: text(vehicle.model),
            year: text(vehicle.year),
            vin: text(vehicle.vin),
            engine_no: text(vehicle.engine_no),
            vehicle_type: text(vehicle.vehicle_type),
            fuel_type: text(vehicle.fuel_type),
            tank_capacity_l: text(vehicle.tank_capacity_l),
            purchase_date: text(vehicle.purchase_date),
            current_odometer_km: text(vehicle.current_odometer_km),
            notes: text(vehicle.notes),
          },
  });

  function onSubmit(values: VehicleFormValues) {
    setFormError(undefined);

    const formData = new FormData();
    if (vehicle !== undefined) formData.set('id', vehicle.id);
    for (const [key, value] of Object.entries(values)) formData.set(key, value);

    startTransition(async () => {
      const action = vehicle === undefined ? createVehicle : updateVehicle;
      const state = await action({}, formData);

      // On success the action redirects and never returns, so anything here is
      // a refusal the server found and the browser could not: a duplicate
      // registration, a role that may not write, a row RLS filtered away.
      if (state.fieldErrors !== undefined) {
        for (const [field, message] of Object.entries(state.fieldErrors)) {
          if (message !== undefined) {
            form.setError(field as keyof VehicleFieldErrors, { message });
          }
        }
      }
      if (state.error !== undefined) setFormError(state.error);
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
        {formError === undefined ? null : (
          <p
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {formError}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="registration_no"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.registrationNo}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" autoCapitalize="characters" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="vehicle_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.vehicleType}</FormLabel>
                <FormControl>
                  {/* A datalist, not a select: BRD open question 234 asks
                      whether trailers are tracked separately, so the list of
                      types is not settled. Suggest what the fleet already
                      uses; accept anything. */}
                  <Input {...field} list="vehicle-type-options" autoComplete="off" />
                </FormControl>
                <datalist id="vehicle-type-options">
                  {typeSuggestions.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="make"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.make}</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="model"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.model}</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="year"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.year}</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    inputMode="numeric"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="fuel_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.fuelType}</FormLabel>
                <FormControl>
                  <Input {...field} list="fuel-type-options" autoComplete="off" />
                </FormControl>
                <datalist id="fuel-type-options">
                  {fuelSuggestions.map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="vin"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.vin}</FormLabel>
                <FormControl>
                  <Input {...field}  autoComplete="off" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="engine_no"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.engineNo}</FormLabel>
                <FormControl>
                  <Input {...field}  autoComplete="off" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="tank_capacity_l"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.tankCapacityL}</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="purchase_date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.vehicles.fields.purchaseDate}</FormLabel>
                <FormControl>
                  <Input type="date" {...field}  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="current_odometer_km"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {strings.vehicles.fields.currentOdometerKm}
                </FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    inputMode="numeric"
                    {...field}
                  />
                </FormControl>
                <FormDescription>{strings.vehicles.odometerHelp}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{strings.vehicles.fields.notes}</FormLabel>
              <FormControl>
                <Textarea rows={3} {...field}  />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? strings.common.loading : strings.common.save}
          </Button>
        </div>
      </form>
    </Form>
  );
}
