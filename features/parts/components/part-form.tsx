'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { strings } from '@/lib/strings';
import type { PartRow } from '@/lib/db';

import { createPart, updatePart } from '../actions';
import {
  PART_CATEGORIES,
  partCreateSchema,
  partUpdateSchema,
  UNIT_SUGGESTIONS,
  type PartCreateInput,
  type PartFieldErrors,
} from '../schema';

/**
 * Create and edit a part.
 *
 * Change 003-parts-stock-ledger / T7. Spec FR-2, FR-3.
 *
 * One form for both, like the vehicle form. The difference that matters is
 * stock: on create the opening stock is asked for once and the database
 * records it as an opening_balance movement; on edit there is no stock field
 * at all, because stock only moves through the ledger (migration 0014).
 *
 * The form holds strings and parses with the same schema the action uses
 * (CLAUDE.md rule 4) -- see vehicle-form.tsx for why the resolver is
 * hand-written.
 */

type PartFormValues = Record<keyof PartCreateInput, string>;

function resolverFor(isCreate: boolean): Resolver<PartFormValues> {
  const schema = isCreate ? partCreateSchema : partUpdateSchema;
  return (values) => {
    const parsed = schema.safeParse(values);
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
}

function text(value: string | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

export function PartForm({ part }: { part?: PartRow }) {
  const isCreate = part === undefined;
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>(undefined);

  const form = useForm<PartFormValues>({
    resolver: resolverFor(isCreate),
    defaultValues: {
      name: text(part?.name),
      part_no: text(part?.part_no),
      category: text(part?.category),
      unit: part === undefined ? 'pcs' : part.unit,
      unit_cost: text(part?.unit_cost),
      supplier: text(part?.supplier),
      min_stock: text(part?.min_stock),
      compatible_vehicle_types: (part?.compatible_vehicle_types ?? []).join(', '),
      opening_stock: '',
    },
  });

  function onSubmit(values: PartFormValues) {
    setFormError(undefined);

    const formData = new FormData();
    if (part !== undefined) formData.set('id', part.id);
    for (const [key, value] of Object.entries(values)) {
      if (key === 'opening_stock' && !isCreate) continue;
      formData.set(key, value);
    }

    startTransition(async () => {
      const action = isCreate ? createPart : updatePart;
      const state = await action({}, formData);

      // On success the action redirects; anything returned is a refusal.
      if (state.fieldErrors !== undefined) {
        for (const [field, message] of Object.entries(state.fieldErrors)) {
          if (message !== undefined) {
            form.setError(field as keyof PartFieldErrors, { message });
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
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.parts.form.name}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="part_no"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.parts.form.partNo}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" />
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
                <FormLabel>{strings.parts.form.category}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder={strings.parts.form.category} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PART_CATEGORIES.map((c) => (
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
            name="unit"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.parts.form.unit}</FormLabel>
                <FormControl>
                  <Input {...field} list="part-unit-options" autoComplete="off" />
                </FormControl>
                <datalist id="part-unit-options">
                  {UNIT_SUGGESTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="unit_cost"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.parts.form.unitCost}</FormLabel>
                <FormControl>
                  <Input type="number" inputMode="decimal" step="0.01" min="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="min_stock"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.parts.form.minStock}</FormLabel>
                <FormControl>
                  <Input type="number" inputMode="decimal" step="any" min="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="supplier"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.parts.form.supplier}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="compatible_vehicle_types"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.parts.form.compatible}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" />
                </FormControl>
                <FormDescription>{strings.parts.form.compatibleHint}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {isCreate ? (
            <FormField
              control={form.control}
              name="opening_stock"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{strings.parts.form.openingStock}</FormLabel>
                  <FormControl>
                    <Input type="number" inputMode="decimal" step="any" min="0" {...field} />
                  </FormControl>
                  <FormDescription>{strings.parts.form.openingStockHint}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <p className="self-end text-sm text-muted-foreground">
              {strings.parts.form.stockNotEditable}
            </p>
          )}
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? strings.common.loading : strings.parts.form.save}
          </Button>
          <Button asChild variant="ghost">
            <Link href={(isCreate ? '/app/parts' : `/app/parts/${part.id}`) as Route}>
              {strings.parts.form.cancel}
            </Link>
          </Button>
        </div>
      </form>
    </Form>
  );
}
