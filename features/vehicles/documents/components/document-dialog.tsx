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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { strings } from '@/lib/strings';
import type { VehicleDocumentRow } from '@/lib/db';

import { addDocument, updateDocument } from '../actions';
import { DOC_TYPES, documentSchema, type DocumentInput } from '../schema';

/**
 * Add, renew or correct a document.
 *
 * Change 002-vehicles-documents-detail / T12. Spec FR-13, FR-14. Decision D2.
 *
 * Three jobs, one dialog, because the fields are identical and only the verb
 * differs:
 *
 *   add     — no document of this type yet.
 *   renew   — a new certificate replaces one that is running out. This INSERTS
 *             (`document` is left undefined and `docType` is pre-filled); the
 *             one it supersedes stays on file, which is the whole of D2.
 *   correct — a reference number was typed wrong. This updates in place,
 *             because nothing about the vehicle's cover changed.
 *
 * The distinction is the one thing a reader of this file must not lose: renew
 * and correct look the same on screen and mean opposite things to the record.
 */

type DocumentFormValues = Record<keyof DocumentInput, string>;

/** The same resolver shape as the vehicle form, and for the same reason. */
const resolver: Resolver<DocumentFormValues> = (values) => {
  const parsed = documentSchema.safeParse(values);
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

function text(value: string | null | undefined): string {
  return value ?? '';
}

interface DocumentDialogProps {
  vehicleId: string;
  /** Present only when correcting an existing document in place. */
  document?: VehicleDocumentRow;
  /** Pre-selected type, for a renewal of a document of that type. */
  docType?: string;
  label: string;
  /** Renewal explains itself; a plain add does not need to. */
  explain?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  size?: 'default' | 'sm';
}

export function DocumentDialog({
  vehicleId,
  document,
  docType,
  label,
  explain,
  variant = 'outline',
  size = 'sm',
}: DocumentDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>(undefined);

  const form = useForm<DocumentFormValues>({
    resolver,
    defaultValues: {
      vehicle_id: vehicleId,
      doc_type: text(document?.doc_type ?? docType),
      provider: text(document?.provider),
      reference_no: text(document?.reference_no),
      issue_date: text(document?.issue_date),
      expiry_date: text(document?.expiry_date),
      notes: text(document?.notes),
    },
  });

  function onSubmit(values: DocumentFormValues) {
    setFormError(undefined);

    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) formData.set(key, value);
    if (document !== undefined) formData.set('id', document.id ?? '');

    startTransition(async () => {
      const action = document === undefined ? addDocument : updateDocument;
      const state = await action({}, formData);

      if (state.fieldErrors !== undefined) {
        for (const [field, message] of Object.entries(state.fieldErrors)) {
          if (message !== undefined) {
            form.setError(field as keyof DocumentFormValues, { message });
          }
        }
        return;
      }

      if (state.error !== undefined) {
        setFormError(state.error);
        return;
      }

      setOpen(false);
      form.reset(values);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size}>
          {label}
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          {explain === undefined ? null : <DialogDescription>{explain}</DialogDescription>}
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

            <FormField
              control={form.control}
              name="doc_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{strings.documents.fields.docType}</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={docType !== undefined || document !== undefined}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={strings.documents.fields.docType} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {DOC_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {strings.documents.docType[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="provider"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{strings.documents.fields.provider}</FormLabel>
                    <FormControl>
                      <Input {...field} autoComplete="off" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="reference_no"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{strings.documents.fields.referenceNo}</FormLabel>
                    <FormControl>
                      <Input {...field} autoComplete="off" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="issue_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{strings.documents.fields.issueDate}</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="expiry_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{strings.documents.fields.expiryDate}</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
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
                  <FormLabel>{strings.documents.fields.notes}</FormLabel>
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
              <Button type="submit" disabled={pending}>
                {pending ? strings.common.loading : strings.common.save}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
