'use client';

import { useState, useTransition } from 'react';
import { useForm, type Resolver } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Textarea } from '@/components/ui/textarea';
import { strings } from '@/lib/strings';
import type { PartRow } from '@/lib/db';

import { stocktake } from '../actions';
import { stocktakeSchema, type StocktakeFieldErrors, type StocktakeInput } from '../schema';
import { formatQty } from './format';

/**
 * Record a physical count.
 *
 * Change 003-parts-stock-ledger / T7. Spec FR-6, FR-7.
 *
 * `expected` is the stock figure shown when the dialog opened, captured then
 * and sent hidden. fn_stocktake refuses the count if stock has moved since,
 * so a count taken against a stale figure cannot silently undo a delivery.
 * The difference itself is worked out by the database, not here.
 */

type StocktakeValues = Record<keyof StocktakeInput, string>;

const resolver: Resolver<StocktakeValues> = (values) => {
  const parsed = stocktakeSchema.safeParse(values);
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

function signed(delta: number): string {
  return delta > 0 ? `+${formatQty(delta)}` : formatQty(delta);
}

export function StocktakeDialog({ part }: { part: PartRow }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>(undefined);
  // The figure the person is counting against, fixed when the dialog opens.
  const [expected, setExpected] = useState(part.qty_in_stock);

  const blank = (): StocktakeValues => ({
    counted: '',
    expected: String(part.qty_in_stock),
    reason: '',
  });

  const form = useForm<StocktakeValues>({ resolver, defaultValues: blank() });

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setMessage(undefined);
      setFormError(undefined);
      setExpected(part.qty_in_stock);
      form.reset(blank());
    }
  }

  function onSubmit(values: StocktakeValues) {
    setFormError(undefined);

    const formData = new FormData();
    formData.set('part_id', part.id);
    for (const [key, value] of Object.entries(values)) formData.set(key, value);

    startTransition(async () => {
      const state = await stocktake({}, formData);

      if (state.fieldErrors !== undefined) {
        for (const [field, msg] of Object.entries(state.fieldErrors)) {
          if (msg !== undefined) form.setError(field as keyof StocktakeFieldErrors, { message: msg });
        }
        return;
      }
      if (state.error !== undefined) {
        setFormError(state.error);
        return;
      }

      const delta = state.delta ?? 0;
      setMessage(
        delta === 0
          ? strings.parts.stocktake.matches
          : strings.parts.stocktake.done.replace('{delta}', signed(delta))
      );
      setOpen(false);
    });
  }

  return (
    <div className="flex items-center gap-2">
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="outline" data-testid="part-stocktake">
            {strings.parts.stocktake.button}
          </Button>
        </DialogTrigger>

        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{strings.parts.stocktake.title}</DialogTitle>
            <DialogDescription data-testid="stocktake-current">
              {strings.parts.stocktake.current.replace(
                '{qty}',
                `${formatQty(expected)} ${part.unit}`
              )}
            </DialogDescription>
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

              <input type="hidden" {...form.register('expected')} />

              <FormField
                control={form.control}
                name="counted"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {strings.parts.stocktake.counted} ({part.unit})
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
                name="reason"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{strings.parts.stocktake.reason}</FormLabel>
                    <FormControl>
                      <Textarea rows={2} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  {strings.common.cancel}
                </Button>
                <Button type="submit" disabled={pending} data-testid="stocktake-submit">
                  {pending ? strings.common.loading : strings.parts.stocktake.submit}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {message === undefined ? null : (
        <span role="status" className="text-sm text-muted-foreground" data-testid="stocktake-done">
          {message}
        </span>
      )}
    </div>
  );
}
