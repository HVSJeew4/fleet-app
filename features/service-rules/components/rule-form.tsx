'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { useForm, useWatch, type FieldErrors, type Resolver } from 'react-hook-form';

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ServiceRuleRow } from '@/lib/db';
import { serviceTypeLabel } from '@/lib/domain/service-type';
import { strings } from '@/lib/strings';

import { saveServiceRule } from '../actions';
import type { RuleScopeOptions } from '../queries';
import { serviceRuleSchema, type RuleField } from '../schema';

/**
 * Add or edit a service rule (FR-16), Fleet Manager only.
 *
 * The form holds strings and parses with the schema the action uses
 * (CLAUDE.md rule 4). Deactivating is the is_active box; there is no delete.
 */

type RuleValues = Record<RuleField, string>;

const resolver: Resolver<RuleValues> = (values) => {
  const parsed = serviceRuleSchema.safeParse(values);
  if (parsed.success) return { values, errors: {} };

  const errors: Record<string, { type: string; message: string }> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in errors)) {
      errors[key] = { type: issue.code, message: issue.message };
    }
  }
  return { values: {}, errors: errors as FieldErrors<RuleValues> };
};

const text = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));

export function RuleForm({ rule, options }: { rule: ServiceRuleRow | null; options: RuleScopeOptions }) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>(undefined);

  const form = useForm<RuleValues>({
    resolver,
    defaultValues: {
      scope: rule?.vehicle_id ? 'vehicle' : 'type',
      vehicle_type: text(rule?.vehicle_type ?? (rule === null ? options.vehicleTypes[0] : '')),
      vehicle_id: text(rule?.vehicle_id),
      service_type: text(rule?.service_type),
      interval_km: text(rule?.interval_km),
      interval_months: text(rule?.interval_months),
      is_active: rule === null || rule.is_active ? 'on' : '',
    },
  });
  const scope = useWatch({ control: form.control, name: 'scope' });

  function onSubmit(values: RuleValues) {
    setFormError(undefined);
    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) formData.set(key, value);
    if (rule !== null) formData.set('id', rule.id);

    startTransition(async () => {
      const state = await saveServiceRule({}, formData);
      // On success the action redirects; anything returned is a refusal.
      if (state.fieldErrors !== undefined) {
        for (const [field, message] of Object.entries(state.fieldErrors)) {
          if (message !== undefined) form.setError(field as RuleField, { message });
        }
      }
      if (state.error !== undefined) setFormError(state.error);
    });
  }

  const t = strings.settings.rules;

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
            name="scope"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.scope}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger data-testid="rule-scope">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="type">{t.scopeType}</SelectItem>
                    <SelectItem value="vehicle">{t.scopeVehicle}</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {scope === 'vehicle' ? (
            <FormField
              control={form.control}
              name="vehicle_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.vehicle}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger data-testid="rule-vehicle">
                        <SelectValue placeholder={t.chooseVehicle} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {options.vehicles.map((v) => (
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
          ) : (
            <FormField
              control={form.control}
              name="vehicle_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.vehicleType}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger data-testid="rule-vehicle-type">
                        <SelectValue placeholder={t.chooseType} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {options.vehicleTypes.map((vt) => (
                        <SelectItem key={vt} value={vt}>
                          {vt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          <FormField
            control={form.control}
            name="service_type"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>{t.service}</FormLabel>
                <FormControl>
                  <Input list="service-types" autoComplete="off" data-testid="rule-service-type" {...field} />
                </FormControl>
                <datalist id="service-types">
                  {options.serviceTypes.map((s) => (
                    <option key={s} value={s} label={serviceTypeLabel(s)} />
                  ))}
                </datalist>
                <FormDescription>{t.serviceHelp}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="interval_km"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.intervalKm}</FormLabel>
                <FormControl>
                  <Input type="number" inputMode="numeric" min={1} data-testid="rule-interval-km" {...field} />
                </FormControl>
                <FormDescription>{t.intervalHelp}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="interval_months"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.intervalMonths}</FormLabel>
                <FormControl>
                  <Input type="number" inputMode="numeric" min={1} data-testid="rule-interval-months" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="is_active"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <div className="flex items-center gap-2">
                  <FormControl>
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={field.value === 'on'}
                      onChange={(e) => field.onChange(e.target.checked ? 'on' : '')}
                      data-testid="rule-active"
                    />
                  </FormControl>
                  <FormLabel className="font-normal">{t.activeLabel}</FormLabel>
                </div>
                <FormDescription>{t.activeHelp}</FormDescription>
              </FormItem>
            )}
          />
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={pending} data-testid="rule-save">
            {t.save}
          </Button>
          <Button asChild variant="outline">
            <Link href={'/app/settings' as Route}>{t.cancel}</Link>
          </Button>
        </div>
      </form>
    </Form>
  );
}
