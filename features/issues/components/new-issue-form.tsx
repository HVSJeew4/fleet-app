'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { useForm, type FieldErrors, type Resolver } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { strings } from '@/lib/strings';

import { createIssue } from '../actions';
import type { IssueVehicleOption } from '../queries';
import {
  consoleIssueSchema,
  ISSUE_CATEGORIES,
  ISSUE_SEVERITIES,
  type ConsoleIssueInput,
} from '../schema';

/**
 * Log an issue from the console (FR-12), for the Fleet Manager and the Editor.
 *
 * The form holds strings and parses with the same schema the action uses
 * (CLAUDE.md rule 4). Reported at is a datetime-local box in the browser's
 * zone; it is sent as an ISO instant so the zone is not lost on the server.
 * No trip and no driver fix: those come only from the driver app.
 */

type Field = keyof ConsoleIssueInput;
type NewIssueValues = Record<Field, string>;

const resolver: Resolver<NewIssueValues> = (values) => {
  const parsed = consoleIssueSchema.safeParse(values);
  if (parsed.success) return { values, errors: {} };

  const errors: Record<string, { type: string; message: string }> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in errors)) {
      errors[key] = { type: issue.code, message: issue.message };
    }
  }
  return { values: {}, errors: errors as FieldErrors<NewIssueValues> };
};

/** Now in the browser's own zone, as a datetime-local value. */
function nowLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function NewIssueForm({ vehicles }: { vehicles: IssueVehicleOption[] }) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>(undefined);

  const form = useForm<NewIssueValues>({
    resolver,
    defaultValues: {
      vehicle_id: '',
      category: '',
      severity: '',
      description: '',
      location_text: '',
      odometer_km: '',
      reported_at: '',
    },
  });

  // "Now" is the browser's clock and zone, so it is filled after hydration
  // rather than rendered on the server.
  useEffect(() => {
    if (form.getValues('reported_at') === '') form.setValue('reported_at', nowLocal());
  }, [form]);

  function onSubmit(values: NewIssueValues) {
    setFormError(undefined);

    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) formData.set(key, value);
    const at = new Date(values.reported_at);
    if (values.reported_at !== '' && !Number.isNaN(at.getTime())) {
      formData.set('reported_at', at.toISOString());
    }

    startTransition(async () => {
      const state = await createIssue({}, formData);

      // On success the action redirects; anything returned is a refusal.
      if (state.fieldErrors !== undefined) {
        for (const [field, message] of Object.entries(state.fieldErrors)) {
          if (message !== undefined) form.setError(field as Field, { message });
        }
      }
      if (state.error !== undefined) setFormError(state.error);
    });
  }

  const f = strings.issues.form;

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
            name="vehicle_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{f.vehicle}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger data-testid="new-issue-vehicle">
                      <SelectValue placeholder={f.vehiclePlaceholder} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.registration_no}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="reported_at"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{f.reportedAt}</FormLabel>
                <FormControl>
                  <Input type="datetime-local" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{f.category}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger data-testid="new-issue-category">
                      <SelectValue placeholder={f.categoryPlaceholder} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {ISSUE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {strings.parts.categories[c]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="severity"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{f.severity}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger data-testid="new-issue-severity">
                      <SelectValue placeholder={f.severityPlaceholder} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {ISSUE_SEVERITIES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {strings.issues.severities[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>{f.description}</FormLabel>
                <FormControl>
                  <Textarea rows={3} maxLength={1000} data-testid="new-issue-description" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="location_text"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{f.location}</FormLabel>
                <FormControl>
                  <Input maxLength={120} autoComplete="off" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="odometer_km"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{f.odometer}</FormLabel>
                <FormControl>
                  <Input type="number" inputMode="numeric" step="1" min="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={pending} data-testid="new-issue-save">
            {pending ? strings.common.loading : f.save}
          </Button>
          <Button asChild variant="ghost">
            <Link href={'/app/issues' as Route}>{f.cancel}</Link>
          </Button>
        </div>
      </form>
    </Form>
  );
}
