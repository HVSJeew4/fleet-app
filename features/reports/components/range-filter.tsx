'use client';

import { useState, useTransition, type FormEvent } from 'react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { strings } from '@/lib/strings';

import { formatRange } from '../format';
import { presetRange, RANGE_PRESETS, rangeQuery, type RangePreset, type ReportRange } from '../schema';

/**
 * The date range and vehicle filter (FR-4). Design D6.
 *
 * It only writes the URL; the server page parses it with rangeFromParams, so
 * an edited URL and a click go through the same validation. `today` comes
 * from the server (Rome), so a preset means the same dates on both sides.
 */

const ALL = '__all__';

export function RangeFilter({
  basePath,
  range,
  today,
  vehicles,
  presets = RANGE_PRESETS,
  keep = {},
}: {
  basePath: string;
  range: ReportRange;
  today: string;
  /** Omit to hide the vehicle select (the vehicle report is already one vehicle). */
  vehicles?: { id: string; registration_no: string }[];
  /** Which preset buttons to show: the expiry calendar looks ahead (009). */
  presets?: readonly RangePreset[];
  /** Other filters to carry through a range change; `page` is never kept. */
  keep?: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const r = strings.reports.range;

  function go(next: { from: string; to: string; vehicle?: string }) {
    const extra = new URLSearchParams(keep).toString();
    const query = extra === '' ? rangeQuery(next) : `${rangeQuery(next)}&${extra}`;
    startTransition(() => router.push(`${basePath}?${query}` as Route));
  }

  function onPreset(preset: RangePreset) {
    go({ ...presetRange(preset, today), vehicle: range.vehicle });
  }

  function onApply(event: FormEvent) {
    event.preventDefault();
    go({ from, to, vehicle: range.vehicle });
  }

  return (
    <div className="flex flex-col gap-3 print:hidden" aria-busy={pending} data-testid="range-filter">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={r.presets}>
        {presets.map((preset) => (
          <Button
            key={preset}
            type="button"
            size="sm"
            variant={range.preset === preset ? 'default' : 'outline'}
            aria-pressed={range.preset === preset}
            onClick={() => onPreset(preset)}
            data-testid={`range-preset-${preset}`}
          >
            {r[preset]}
          </Button>
        ))}

        {vehicles !== undefined ? (
          <Select
            value={range.vehicle ?? ALL}
            onValueChange={(value) =>
              go({ from: range.from, to: range.to, vehicle: value === ALL ? undefined : value })
            }
          >
            <SelectTrigger className="ml-auto w-44" aria-label={r.vehicle} data-testid="range-vehicle">
              <SelectValue placeholder={r.vehicle} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{r.allVehicles}</SelectItem>
              {vehicles.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {v.registration_no}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      <form className="flex flex-wrap items-end gap-2" onSubmit={onApply}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="range-from" className="text-xs">
            {r.from}
          </Label>
          <Input
            id="range-from"
            type="date"
            className="h-8 w-40"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="range-to" className="text-xs">
            {r.to}
          </Label>
          <Input
            id="range-to"
            type="date"
            className="h-8 w-40"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>
          {r.apply}
        </Button>
        <p className="ml-auto text-sm text-muted-foreground" data-testid="range-label">
          {range.preset === 'custom' ? r.custom : r[range.preset]}: {formatRange(range)}
        </p>
      </form>
    </div>
  );
}
