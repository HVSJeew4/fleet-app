'use client';

import { useState, useTransition } from 'react';
import { useForm, type Resolver } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { strings } from '@/lib/strings';
import type { PartRow } from '@/lib/db';

import { stockIn } from '../actions';
import { stockInSchema, type StockInFieldErrors, type StockInInput } from '../schema';

/**
 * Book a delivery into stock.
 *
 * Change 003-parts-stock-ledger / T7. Spec FR-5.
 *
 * Writes one `in` movement; the database moves the stock figure. Unit cost and
 * supplier start from the part's own, because most deliveries repeat them.
 */

type StockInValues = Record<keyof StockInInput, string>;

const resolver: Resolver<StockInValues> = (values) => {
  const parsed = stockInSchema.safeParse(values);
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

/** Today in the browser's own calendar, as YYYY-MM-DD. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function StockInDialog({ part }: { part: PartRow }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>(undefined);

  const blank = (): StockInValues => ({
    date: today(),
    quantity: '',
    unit_cost: String(part.unit_cost),
    supplier: part.supplier ?? '',
  });

  const form = useForm<StockInValues>({ resolver, defaultValues: blank() });

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setDone(false);
      setFormError(undefined);
      form.reset(blank());
    }
  }

  function onSubmit(values: StockInValues) {
    setFormError(undefined);

    const formData = new FormData();
    formData.set('part_id', part.id);
    for (const [key, value] of Object.entries(values)) formData.set(key, value);

    startTransition(async () => {
      const state = await stockIn({}, formData);

      if (state.fieldErrors !== undefined) {
        for (const [field, message] of Object.entries(state.fieldErrors)) {
          if (message !== undefined) {
            form.setError(field as keyof StockInFieldErrors, { message });
          }
        }
        return;
      }
      if (state.error !== undefined) {
        setFormError(state.error);
        return;
      }

      setDone(true);
      setOpen(false);
    });
  }

  return (
    <div className="flex items-center gap-2">
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="outline" data-testid="part-stock-in">
            {strings.parts.stockIn.button}
          </Button>
        </DialogTrigger>

        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{strings.parts.stockIn.title}</DialogTitle>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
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
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{strings.parts.stockIn.date}</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="quantity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {strings.parts.stockIn.quantity} ({part.unit})
                      </FormLabel>
                      <FormControl>
                        <Input type="number" inputMode="decimal" step="any" min="0" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="unit_cost"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{strings.parts.stockIn.unitCost}</FormLabel>
                      <FormControl>
                        <Input type="number" inputMode="decimal" step="0.01" min="0" {...field} />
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
                      <FormLabel>{strings.parts.stockIn.supplier}</FormLabel>
                      <FormControl>
                        <Input {...field} autoComplete="off" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  {strings.common.cancel}
                </Button>
                <Button type="submit" disabled={pending} data-testid="stock-in-submit">
                  {pending ? strings.common.loading : strings.parts.stockIn.submit}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {done ? (
        <span role="status" className="text-sm text-muted-foreground" data-testid="stock-in-done">
          {strings.parts.stockIn.done}
        </span>
      ) : null}
    </div>
  );
}
