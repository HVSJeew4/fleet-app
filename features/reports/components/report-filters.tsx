'use client';

import { useTransition } from 'react';
import type { Route } from 'next';
import Link from 'next/link';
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

import type { ReportFilterOption } from '../definitions/types';

/**
 * A report's own filters (spec FR-4, FR-5). Each change navigates, keeping
 * the range and the other filters and going back to page 1; the server parses
 * the URL again, so a hand-edited link is validated the same way.
 */

const ANY = '__any__';

export interface ResolvedFilter {
  key: string;
  label: string;
  options: ReportFilterOption[];
}

export function ReportFilters({
  basePath,
  rangeQuery,
  filters,
  current,
}: {
  basePath: string;
  /** from, to and vehicle, already serialised. */
  rangeQuery: string;
  filters: ResolvedFilter[];
  current: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const l = strings.reports.list;

  if (filters.length === 0) return null;

  function hrefWith(next: Record<string, string>): Route {
    const own = new URLSearchParams(next).toString();
    return `${basePath}?${rangeQuery}${own === '' ? '' : `&${own}`}` as Route;
  }

  function onSelect(key: string) {
    return (value: string) => {
      const next = { ...current };
      if (value === ANY) delete next[key];
      else next[key] = value;
      startTransition(() => router.push(hrefWith(next)));
    };
  }

  return (
    <div className="flex flex-wrap items-center gap-3 print:hidden" aria-busy={pending} data-testid="report-filters">
      {filters.map((f) => (
        <Select key={f.key} value={current[f.key] ?? ANY} onValueChange={onSelect(f.key)}>
          <SelectTrigger className="w-48" aria-label={f.label} data-testid={`report-filter-${f.key}`}>
            <SelectValue placeholder={f.label} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{`${f.label}: ${l.any}`}</SelectItem>
            {f.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
      {Object.keys(current).length > 0 ? (
        <Button asChild variant="ghost" size="sm">
          <Link href={hrefWith({})}>{l.clear}</Link>
        </Button>
      ) : null}
    </div>
  );
}
