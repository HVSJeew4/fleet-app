'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';
import type { OutboxItem, OutboxState } from '@/offline/outbox-core';

import { formatDateTime, ScreenHeader } from './shared';

/**
 * The outbox: every item on the phone, newest first, with its sync state.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-17, EC-1, EC-5.
 *
 * Failed items get Retry and Remove. Remove asks first, because the item was
 * never sent and removing it loses the driver's entry for good.
 */

const STATE_LABEL: Record<OutboxState, string> = {
  pending: strings.driver.syncSavedOnPhone,
  sending: strings.driver.syncSending,
  synced: strings.driver.syncSynced,
  failed: strings.driver.syncFailed,
};

const STATE_TONE: Record<OutboxState, string> = {
  pending: 'bg-status-upcoming-surface text-status-upcoming',
  sending: 'bg-status-upcoming-surface text-status-upcoming',
  synced: 'bg-status-ok-surface text-status-ok',
  failed: 'bg-status-overdue-surface text-status-overdue',
};

export function OutboxScreen({
  items,
  retry,
  remove,
  onBack,
}: {
  items: readonly OutboxItem[];
  retry: (id: string) => Promise<void>;
  remove: (id: string) => Promise<boolean>;
  onBack: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const newestFirst = [...items].sort((a, b) => b.createdAt - a.createdAt);

  async function run(id: string, action: () => Promise<unknown>) {
    setBusy(id);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title={strings.driver.outbox} onBack={onBack} />
      {newestFirst.length === 0 ? (
        <p className="text-sm text-muted-foreground">{strings.driver.outboxEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {newestFirst.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-border bg-card p-4"
              data-testid="outbox-item"
              data-state={item.state}
              data-kind={item.kind}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {strings.driver.outboxKinds[item.kind]}
                    {item.label ? ` · ${item.label}` : ''}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-md px-2 py-1 text-xs font-medium',
                    STATE_TONE[item.state]
                  )}
                  data-testid="outbox-state"
                >
                  {STATE_LABEL[item.state]}
                </span>
              </div>
              {item.state === 'failed' && item.error !== undefined ? (
                <p className="mt-2 text-sm text-status-overdue">{strings.driver.errors[item.error]}</p>
              ) : null}
              {item.state === 'failed' ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    className="h-12"
                    disabled={busy !== null}
                    onClick={() => void run(item.id, () => retry(item.id))}
                    data-testid="outbox-retry"
                  >
                    {strings.driver.retry}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12"
                    disabled={busy !== null}
                    onClick={() => {
                      if (window.confirm(strings.driver.removeConfirm)) {
                        void run(item.id, () => remove(item.id));
                      }
                    }}
                    data-testid="outbox-remove"
                  >
                    {strings.driver.remove}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
