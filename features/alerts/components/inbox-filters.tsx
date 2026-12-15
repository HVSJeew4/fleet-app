'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { strings } from '@/lib/strings';

import { ALERT_TYPES, OPEN_ALERT_LEVELS, type AlertFilters } from '../schema';

/**
 * The inbox filters (FR-8). They live in the URL; changing one navigates so
 * the server page re-reads with them. Same shape as the issues board filters.
 */

const ALL = '__all__';
const BASE_PATH = '/app/alerts';

type Current = Record<'type' | 'level' | 'vehicle' | 'ack', string>;

function hrefFor(filters: Current): Route {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    // 'open' is the default, so it stays out of the URL.
    if (value !== '' && !(key === 'ack' && value === 'open')) params.set(key, value);
  }
  const query = params.toString();
  return (query === '' ? BASE_PATH : `${BASE_PATH}?${query}`) as Route;
}

export function InboxFilters({
  filters,
  vehicles,
}: {
  filters: AlertFilters;
  vehicles: { id: string; registration_no: string }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const current: Current = {
    type: filters.type ?? '',
    level: filters.level ?? '',
    vehicle: filters.vehicle ?? '',
    ack: filters.ack,
  };

  function onSelect(key: keyof Current) {
    return (value: string) =>
      startTransition(() => router.push(hrefFor({ ...current, [key]: value === ALL ? '' : value })));
  }

  const f = strings.alerts.filters;
  const filtered =
    current.type !== '' || current.level !== '' || current.vehicle !== '' || current.ack !== 'open';

  return (
    <div className="flex flex-wrap items-center gap-3" aria-busy={pending}>
      <Select value={current.ack} onValueChange={onSelect('ack')}>
        <SelectTrigger className="w-44" aria-label={f.show} data-testid="alert-filter-ack">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="open">{f.unacknowledged}</SelectItem>
          <SelectItem value="all">{f.all}</SelectItem>
        </SelectContent>
      </Select>

      <Select value={current.level === '' ? ALL : current.level} onValueChange={onSelect('level')}>
        <SelectTrigger className="w-36" aria-label={f.level} data-testid="alert-filter-level">
          <SelectValue placeholder={f.level} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{`${f.level}: ${f.any}`}</SelectItem>
          {OPEN_ALERT_LEVELS.map((l) => (
            <SelectItem key={l} value={l}>
              {strings.alertLevel[l]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={current.type === '' ? ALL : current.type} onValueChange={onSelect('type')}>
        <SelectTrigger className="w-40" aria-label={f.type} data-testid="alert-filter-type">
          <SelectValue placeholder={f.type} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{`${f.type}: ${f.any}`}</SelectItem>
          {ALERT_TYPES.map((t) => (
            <SelectItem key={t} value={t}>
              {strings.alerts.types[t]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={current.vehicle === '' ? ALL : current.vehicle} onValueChange={onSelect('vehicle')}>
        <SelectTrigger className="w-44" aria-label={f.vehicle} data-testid="alert-filter-vehicle">
          <SelectValue placeholder={f.vehicle} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{f.anyVehicle}</SelectItem>
          {vehicles.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.registration_no}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {filtered ? (
        <Button asChild variant="ghost" size="sm">
          <Link href={BASE_PATH as Route}>{f.clear}</Link>
        </Button>
      ) : null}
    </div>
  );
}
