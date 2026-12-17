'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import {
  useFieldArray,
  useForm,
  useWatch,
  type FieldErrors,
  type Resolver,
} from 'react-hook-form';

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
import { Textarea } from '@/components/ui/textarea';
import { serviceTypeLabel } from '@/lib/domain/service-type';
import { strings } from '@/lib/strings';

import { formatEur } from '@/features/parts/components/format';

import { saveMaintenance } from '../actions';
import type { IssueOption, MaintenanceDetail, PartOption } from '../queries';
import {
  MAINTENANCE_CATEGORIES,
  maintenanceSchema,
  partsCostDifference,
  PERFORMED_BY,
  RECORD_TYPES,
  type MaintenanceInput,
} from '../schema';
import type { VehicleOption } from './maintenance-table';

/**
 * Create and edit a maintenance record with its parts lines.
 *
 * Change 004-maintenance-records / T6. Spec FR-4, FR-5, FR-6.
 *
 * The form holds strings and parses with the same schema the action uses
 * (CLAUDE.md rule 4). The lines go to the server as one JSON hidden field
 * named `lines` (design key decision 1), each existing line keeping its id so
 * the database can tell an edited line from a new one.
 *
 * Parts cost follows the lines total until the user types into it; after that
 * a difference is only a hint (FR-6). Nothing here computes stock or the
 * record's total cost: the database does.
 */

const NONE = '__none__';

interface LineValues {
  /** The saved line's id, '' for a new line. Not `id`: useFieldArray owns that key. */
  line_id: string;
  part_id: string;
  quantity: string;
  unit_cost: string;
}

type ScalarField = Exclude<keyof MaintenanceInput, 'lines' | 'id'>;
type MaintenanceFormValues = Record<ScalarField, string> & { lines: LineValues[] };

const blankToUndefined = (v: string) => (v.trim() === '' ? undefined : v);

/** The lines as the schema and the action expect them. */
function linesPayload(lines: LineValues[]) {
  return lines.map((l) => ({
    ...(l.line_id === '' ? {} : { id: l.line_id }),
    part_id: l.part_id,
    quantity: blankToUndefined(l.quantity),
    unit_cost: blankToUndefined(l.unit_cost),
  }));
}

const resolver: Resolver<MaintenanceFormValues> = (values) => {
  const parsed = maintenanceSchema.safeParse({ ...values, lines: linesPayload(values.lines) });
  if (parsed.success) return { values, errors: {} };

  const errors: Record<string, unknown> = {};
  const lineErrors: Record<string, { type: string; message: string }>[] = [];
  for (const issue of parsed.error.issues) {
    const [key, index, field] = issue.path;
    if (key === 'lines' && typeof index === 'number' && typeof field === 'string') {
      const line = (lineErrors[index] ??= {});
      if (!(field in line)) line[field] = { type: issue.code, message: issue.message };
    } else if (typeof key === 'string' && !(key in errors)) {
      errors[key] = { type: issue.code, message: issue.message };
    }
  }
  if (lineErrors.length > 0 && !('lines' in errors)) errors.lines = lineErrors;
  return { values: {}, errors: errors as FieldErrors<MaintenanceFormValues> };
};

function text(value: string | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** A stored timestamp as a datetime-local value; the same digits it was saved with. */
function dateTimeLocal(value: string | null | undefined): string {
  return value === null || value === undefined ? '' : value.slice(0, 16);
}

/** Today in the browser's own calendar, as YYYY-MM-DD. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toNumber(value: string): number {
  const n = Number(value);
  return value.trim() === '' || !Number.isFinite(n) ? 0 : n;
}

function linesTotal(lines: LineValues[]): number {
  return Math.round(
    lines.reduce((sum, l) => sum + toNumber(l.quantity) * toNumber(l.unit_cost), 0) * 100
  ) / 100;
}

export function MaintenanceForm({
  record,
  vehicleId,
  issueId,
  vehicles,
  serviceTypes,
  issues,
  parts,
}: {
  /** The record being edited; undefined on create. */
  record?: MaintenanceDetail;
  /** The vehicle whose service types and issues are offered. */
  vehicleId: string;
  /**
   * An issue to preselect on create (change 006, D9: Log repair). It must be
   * one of `issues`; the page checks. A record that fixes an issue is a repair.
   */
  issueId?: string;
  vehicles: VehicleOption[];
  serviceTypes: string[];
  issues: IssueOption[];
  parts: PartOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>(undefined);

  const saved = record?.record;
  const initialLines: LineValues[] = (record?.lines ?? []).map((l) => ({
    line_id: l.id,
    part_id: l.part_id,
    quantity: String(l.quantity),
    unit_cost: String(l.unit_cost),
  }));

  // Parts cost follows the lines until the user types into it. A saved record
  // whose parts cost already differs from its lines was typed by someone.
  const [partsCostTyped, setPartsCostTyped] = useState(
    saved !== undefined && partsCostDifference(saved.parts_cost, record?.lines ?? []) !== 0
  );

  const form = useForm<MaintenanceFormValues>({
    resolver,
    defaultValues: {
      vehicle_id: saved?.vehicle_id ?? vehicleId,
      issue_id: saved === undefined ? text(issueId) : text(saved.issue_id),
      record_type:
        saved === undefined ? (issueId === undefined ? '' : 'repair') : saved.record_type,
      category: text(saved?.category),
      service_type: text(saved?.service_type),
      date: saved?.date ?? today(),
      odometer_km: text(saved?.odometer_km),
      problem: text(saved?.problem),
      work_done: text(saved?.work_done),
      fault_codes: text(saved?.fault_codes),
      performed_by: saved?.performed_by ?? 'in_house',
      garage_name: text(saved?.garage_name),
      garage_location: text(saved?.garage_location),
      labour_hours: text(saved?.labour_hours),
      labour_cost: text(saved?.labour_cost),
      parts_cost: saved === undefined ? '0' : String(saved.parts_cost),
      downtime_start: dateTimeLocal(saved?.downtime_start),
      downtime_end: dateTimeLocal(saved?.downtime_end),
      notes: text(saved?.notes),
      lines: initialLines,
    },
  });

  const lines = useFieldArray({ control: form.control, name: 'lines' });
  const recordType = useWatch({ control: form.control, name: 'record_type' });
  const watchedLines = useWatch({ control: form.control, name: 'lines' });
  const partsCost = useWatch({ control: form.control, name: 'parts_cost' });

  const total = linesTotal(watchedLines);
  const difference =
    partsCost.trim() === '' || !Number.isFinite(Number(partsCost))
      ? 0
      : partsCostDifference(
          Number(partsCost),
          watchedLines.map((l) => ({ quantity: toNumber(l.quantity), unit_cost: toNumber(l.unit_cost) }))
        );

  // Parts cost stays on the lines total until the user has typed into it.
  useEffect(() => {
    if (!partsCostTyped) form.setValue('parts_cost', String(total));
  }, [form, partsCostTyped, total]);

  function onVehicleChange(next: string) {
    form.setValue('vehicle_id', next);
    // Service types and issues belong to the vehicle: reload them for the new one.
    form.setValue('service_type', '');
    form.setValue('issue_id', '');
    const base = saved === undefined ? '/app/maintenance/new' : `/app/maintenance/${saved.id}/edit`;
    router.replace(`${base}?vehicle=${next}` as Route, { scroll: false });
  }

  function onPartChange(index: number, partId: string) {
    form.setValue(`lines.${index}.part_id`, partId, { shouldValidate: form.formState.isSubmitted });
    const part = parts.find((p) => p.id === partId);
    if (part !== undefined) form.setValue(`lines.${index}.unit_cost`, String(part.unit_cost));
  }

  function onSubmit(values: MaintenanceFormValues) {
    setFormError(undefined);

    const formData = new FormData();
    if (saved !== undefined) formData.set('id', saved.id);
    for (const [key, value] of Object.entries(values)) {
      if (key === 'lines') continue;
      if (typeof value === 'string') formData.set(key, value);
    }
    formData.set(
      'lines',
      JSON.stringify(
        linesPayload(values.lines).map((l) => ({
          ...l,
          quantity: Number(l.quantity),
          unit_cost: Number(l.unit_cost),
        }))
      )
    );

    startTransition(async () => {
      const state = await saveMaintenance({}, formData);

      // On success the action redirects; anything returned is a refusal.
      if (state.fieldErrors !== undefined) {
        for (const [field, message] of Object.entries(state.fieldErrors)) {
          if (message !== undefined) {
            form.setError(field as ScalarField | 'lines', { message });
          }
        }
      }
      if (state.error !== undefined) setFormError(state.error);
    });
  }

  // A saved service type no longer among the active rules stays selectable.
  const serviceTypeOptions =
    saved?.service_type !== null &&
    saved?.service_type !== undefined &&
    !serviceTypes.includes(saved.service_type)
      ? [saved.service_type, ...serviceTypes]
      : serviceTypes;

  const linesError = form.formState.errors.lines;
  const linesMessage =
    linesError !== undefined && !Array.isArray(linesError) ? linesError.message : undefined;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
        {saved === undefined ? null : <input type="hidden" name="id" value={saved.id} />}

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
                <FormLabel>{strings.maintenance.form.vehicle}</FormLabel>
                <Select value={field.value} onValueChange={onVehicleChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder={strings.maintenance.form.vehicle} />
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
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.date}</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="record_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.recordType}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder={strings.maintenance.form.recordType} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {RECORD_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {strings.maintenance.recordTypes[t]}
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
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.category}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder={strings.maintenance.form.category} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {MAINTENANCE_CATEGORIES.map((c) => (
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

          {recordType === 'service' ? (
            <FormField
              control={form.control}
              name="service_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{strings.maintenance.form.serviceType}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={strings.maintenance.form.serviceTypePlaceholder} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {serviceTypeOptions.map((s) => (
                        <SelectItem key={s} value={s}>
                          {serviceTypeLabel(s)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {serviceTypeOptions.length === 0 ? (
                    <FormDescription>{strings.maintenance.form.noServiceTypes}</FormDescription>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}

          {recordType === 'repair' ? (
            <FormField
              control={form.control}
              name="issue_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{strings.maintenance.form.issue}</FormLabel>
                  <Select
                    value={field.value === '' ? NONE : field.value}
                    onValueChange={(v) => field.onChange(v === NONE ? '' : v)}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={strings.maintenance.form.noIssue} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={NONE}>{strings.maintenance.form.noIssue}</SelectItem>
                      {issues.map((i) => (
                        <SelectItem key={i.id} value={i.id}>
                          {i.description}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}

          <FormField
            control={form.control}
            name="odometer_km"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.odometer}</FormLabel>
                <FormControl>
                  <Input type="number" inputMode="numeric" step="1" min="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="performed_by"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.performedBy}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder={strings.maintenance.form.performedBy} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PERFORMED_BY.map((p) => (
                      <SelectItem key={p} value={p}>
                        {strings.maintenance.performedBy[p]}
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
            name="garage_name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.garageName}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="garage_location"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.garageLocation}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="problem"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>{strings.maintenance.form.problem}</FormLabel>
                <FormControl>
                  <Textarea rows={2} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="work_done"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>{strings.maintenance.form.workDone}</FormLabel>
                <FormControl>
                  <Textarea rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="fault_codes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.faultCodes}</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="off" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="labour_hours"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.labourHours}</FormLabel>
                <FormControl>
                  <Input type="number" inputMode="decimal" step="0.25" min="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="labour_cost"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.labourCost}</FormLabel>
                <FormControl>
                  <Input type="number" inputMode="decimal" step="0.01" min="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="parts_cost"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.partsCost}</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    {...field}
                    onChange={(e) => {
                      setPartsCostTyped(true);
                      field.onChange(e);
                    }}
                  />
                </FormControl>
                {difference === 0 ? null : (
                  <FormDescription data-testid="maintenance-parts-cost-hint">
                    {strings.maintenance.form.differsBy(formatEur(difference))}
                  </FormDescription>
                )}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="downtime_start"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.downtimeStart}</FormLabel>
                <FormControl>
                  <Input type="datetime-local" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="downtime_end"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{strings.maintenance.form.downtimeEnd}</FormLabel>
                <FormControl>
                  <Input type="datetime-local" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="notes"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>{strings.maintenance.form.notes}</FormLabel>
                <FormControl>
                  <Textarea rows={2} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <fieldset className="flex flex-col gap-3 rounded-md border p-4">
          <legend className="px-1 text-sm font-medium">{strings.maintenance.form.lines}</legend>

          {lines.fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">{strings.maintenance.form.linesEmpty}</p>
          ) : null}

          {lines.fields.map((line, index) => (
            <div
              key={line.id}
              data-testid="maintenance-line"
              className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_9rem_auto]"
            >
              <FormField
                control={form.control}
                name={`lines.${index}.part_id`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{strings.maintenance.form.part}</FormLabel>
                    <Select value={field.value} onValueChange={(v) => onPartChange(index, v)}>
                      <FormControl>
                        <SelectTrigger data-testid="maintenance-line-part" className="w-full">
                          <SelectValue placeholder={strings.maintenance.form.partPlaceholder} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {parts.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.part_no === null ? p.name : `${p.part_no} — ${p.name}`}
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
                name={`lines.${index}.quantity`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{strings.maintenance.form.quantity}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        data-testid="maintenance-line-quantity"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name={`lines.${index}.unit_cost`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{strings.maintenance.form.unitCost}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button
                type="button"
                variant="ghost"
                className="sm:mt-6"
                onClick={() => lines.remove(index)}
              >
                <Trash2 className="size-4" aria-hidden />
                {strings.maintenance.form.removeLine}
              </Button>
            </div>
          ))}

          {linesMessage === undefined ? null : (
            <p role="alert" className="text-sm text-destructive">
              {linesMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              data-testid="maintenance-line-add"
              onClick={() => lines.append({ line_id: '', part_id: '', quantity: '1', unit_cost: '' })}
            >
              <Plus className="size-4" aria-hidden />
              {strings.maintenance.form.addLine}
            </Button>
            <span className="text-sm text-muted-foreground">
              {strings.maintenance.form.linesTotal}:{' '}
              <span className="font-medium tabular-nums">{formatEur(total)}</span>
            </span>
          </div>
        </fieldset>

        <div className="flex gap-3">
          <Button type="submit" disabled={pending} data-testid="maintenance-save">
            {pending ? strings.common.loading : strings.maintenance.form.save}
          </Button>
          <Button asChild variant="ghost">
            <Link
              href={
                (saved === undefined ? '/app/maintenance' : `/app/maintenance/${saved.id}`) as Route
              }
            >
              {strings.maintenance.form.cancel}
            </Link>
          </Button>
        </div>
      </form>
    </Form>
  );
}
