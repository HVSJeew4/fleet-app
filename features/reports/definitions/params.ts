import { z } from 'zod';

import { rangeFromParams, rangeQuery } from '../schema';
import type { ReportDefinition, ReportParams } from './types';

/**
 * URL → report parameters (spec FR-5, AC-6). Design D4.
 *
 * The range goes through the shared 008 parser with the report's own default
 * (the expiry calendar looks ahead). An own filter survives only if it is one
 * of its options, or a uuid for a list loaded at request time; anything else
 * is dropped, never an error. `page` is clamped to 1 … 1000.
 */

type SearchParams = Record<string, string | string[] | undefined>;

const uuid = z.guid();
export const MAX_PAGE = 1000;

function first(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v === undefined || v.trim() === '' ? undefined : v.trim();
}

export function reportParamsFromSearch(
  def: Pick<ReportDefinition, 'defaultPreset' | 'presets' | 'filters'>,
  searchParams: SearchParams,
  today: string
): ReportParams {
  const range = rangeFromParams(searchParams, today, def.defaultPreset, def.presets);

  const filters: Record<string, string> = {};
  for (const f of def.filters) {
    const value = first(searchParams[f.key]);
    if (value === undefined) continue;
    const ok =
      typeof f.options === 'string'
        ? uuid.safeParse(value).success
        : f.options.some((o) => o.value === value);
    if (ok) filters[f.key] = value;
  }

  const pageRaw = Number(first(searchParams.page));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? Math.min(pageRaw, MAX_PAGE) : 1;

  return { range, filters, page };
}

/** The query string for these parameters; `page` only when above 1. */
export function reportQuery(params: ReportParams, page = params.page): string {
  const own = new URLSearchParams(params.filters).toString();
  const parts = [rangeQuery(params.range)];
  if (own !== '') parts.push(own);
  if (page > 1) parts.push(`page=${page}`);
  return parts.join('&');
}
