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

import type { IssueVehicleOption } from '../queries';
import { ISSUE_SEVERITIES, type IssueBoardFilters } from '../schema';

/**
 * The board's vehicle and severity filters (FR-9). They live in the URL, and
 * changing one navigates so the server page re-reads with them.
 */

const ALL = '__all__';
const BASE_PATH = '/app/issues';

function hrefFor(filters: Record<keyof IssueBoardFilters, string>): Route {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '') params.set(key, value);
  }
  const query = params.toString();
  return (query === '' ? BASE_PATH : `${BASE_PATH}?${query}`) as Route;
}

export function BoardFilters({
  filters,
  vehicles,
}: {
  filters: IssueBoardFilters;
  vehicles: IssueVehicleOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const current = { vehicle: filters.vehicle ?? '', severity: filters.severity ?? '' };

  function onSelect(key: keyof IssueBoardFilters) {
    return (value: string) =>
      startTransition(() =>
        router.push(hrefFor({ ...current, [key]: value === ALL ? '' : value }))
      );
  }

  return (
    <div className="flex flex-wrap items-center gap-3" aria-busy={pending}>
      <Select
        value={current.vehicle === '' ? ALL : current.vehicle}
        onValueChange={onSelect('vehicle')}
      >
        <SelectTrigger
          className="w-44"
          aria-label={strings.issues.filters.vehicle}
          data-testid="issue-filter-vehicle"
        >
          <SelectValue placeholder={strings.issues.filters.vehicle} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{strings.issues.filters.allVehicles}</SelectItem>
          {vehicles.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.registration_no}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={current.severity === '' ? ALL : current.severity}
        onValueChange={onSelect('severity')}
      >
        <SelectTrigger
          className="w-44"
          aria-label={strings.issues.filters.severity}
          data-testid="issue-filter-severity"
        >
          <SelectValue placeholder={strings.issues.filters.severity} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{strings.issues.filters.allSeverities}</SelectItem>
          {ISSUE_SEVERITIES.map((s) => (
            <SelectItem key={s} value={s}>
              {strings.issues.severities[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {current.vehicle === '' && current.severity === '' ? null : (
        <Button asChild variant="ghost" size="sm">
          <Link href={BASE_PATH as Route}>{strings.issues.filters.clear}</Link>
        </Button>
      )}
    </div>
  );
}
