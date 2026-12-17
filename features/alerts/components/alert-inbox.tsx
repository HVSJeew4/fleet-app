'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AlertLevelBadge } from '@/features/shared/status-badge';
import { alertMessage, alertTitle } from '@/lib/domain/alert-text';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { acknowledgeAlerts } from '../actions';
import type { InboxAlert } from '../queries';
import type { AckState } from '../schema';
import { AckButton } from './ack-button';
import { alertSourceHref } from './format';

/**
 * The alerts inbox table (FR-8, FR-9, FR-10).
 *
 * One page of up to INBOX_PAGE_SIZE rows; the page adds Previous / Next.
 * Selection is client state; the bulk form posts the selected ids as hidden
 * inputs, so each row's own Acknowledge form never nests inside it.
 */
export function AlertInbox({
  rows,
  total,
  offset,
  emptyMessage,
}: {
  rows: InboxAlert[];
  total: number;
  /** Rows before this page, for the "Showing 51–100 of 250" line. */
  offset: number;
  emptyMessage: string;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [state, formAction, pending] = useActionState<AckState, FormData>(
    async (previous, formData) => {
      const result = await acknowledgeAlerts(previous, formData);
      if (result.ok === true) setSelected(new Set());
      return result;
    },
    {}
  );

  const ackable = rows.filter((r) => r.acknowledged_at === null).map((r) => r.id);
  const allSelected = ackable.length > 0 && ackable.every((id) => selected.has(id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-md border px-4 py-8 text-center text-sm text-muted-foreground" data-testid="alerts-empty">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <form action={formAction} className="flex flex-wrap items-center gap-3">
        {[...selected].map((id) => (
          <input key={id} type="hidden" name="ids" value={id} />
        ))}
        <Button
          type="submit"
          size="sm"
          disabled={pending || selected.size === 0}
          data-testid="alerts-ack-selected"
        >
          {strings.alerts.acknowledgeSelected}
          {selected.size > 0 ? ` (${selected.size})` : ''}
        </Button>
        <span className="text-sm text-muted-foreground" data-testid="alerts-total">
          {strings.alerts.showing(offset + 1, offset + rows.length, total)}
        </span>
        {state.error === undefined ? null : (
          <span role="alert" className="text-sm text-destructive">
            {state.error}
          </span>
        )}
      </form>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  aria-label={strings.alerts.selectAll}
                  checked={allSelected}
                  disabled={ackable.length === 0}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(ackable))}
                  data-testid="alerts-select-all"
                />
              </TableHead>
              <TableHead>{strings.alerts.columns.level}</TableHead>
              <TableHead>{strings.alerts.columns.type}</TableHead>
              <TableHead>{strings.alerts.columns.alert}</TableHead>
              <TableHead>{strings.alerts.columns.vehicle}</TableHead>
              <TableHead>{strings.alerts.columns.raised}</TableHead>
              <TableHead>{strings.alerts.columns.acknowledged}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((a) => {
              const href = alertSourceHref(a);
              return (
                <TableRow key={a.id} data-testid="alert-row" data-alert-id={a.id}>
                  <TableCell>
                    {a.acknowledged_at === null ? (
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        aria-label={strings.alerts.selectRow}
                        checked={selected.has(a.id)}
                        onChange={() => toggle(a.id)}
                      />
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <AlertLevelBadge level={a.level} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{strings.alerts.types[a.alert_type]}</TableCell>
                  <TableCell className="max-w-md">
                    {href === null ? (
                      <span className="font-medium">{alertTitle(a)}</span>
                    ) : (
                      <Link href={href} className="font-medium hover:underline">
                        {alertTitle(a)}
                      </Link>
                    )}
                    {a.message === null ? null : (
                      <p className="truncate text-xs text-muted-foreground">{alertMessage(a)}</p>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {a.vehicle_id === null || a.registration_no === null ? (
                      '—'
                    ) : (
                      <Link href={`/app/vehicles/${a.vehicle_id}`} className="hover:underline">
                        {a.registration_no}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(a.created_at)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {a.acknowledged_at === null ? (
                      <AckButton alertId={a.id} />
                    ) : (
                      <span className="text-muted-foreground">
                        {strings.alerts.acknowledgedBy(
                          a.acknowledger ?? strings.common.unknownUser,
                          formatDate(a.acknowledged_at)
                        )}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
