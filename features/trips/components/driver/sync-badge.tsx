'use client';

import { CloudCheck, CloudUpload, TriangleAlert } from 'lucide-react';

import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';
import type { OutboxItem } from '@/offline/outbox-core';

/**
 * The sync badge shown on every driver screen; tapping it opens the outbox.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-17, ARCHITECTURE 8 ("always
 * show sync state").
 *
 * Green "Synced" when nothing is waiting, amber with the count while items
 * wait, red while an item has been refused and blocks the queue.
 */
export function SyncBadge({
  items,
  onOpen,
}: {
  items: readonly OutboxItem[] | null;
  onOpen: () => void;
}) {
  const unsent = items?.filter((i) => i.state !== 'synced') ?? [];
  const failed = unsent.some((i) => i.state === 'failed');
  const loading = items === null;

  const tone = loading
    ? 'bg-muted text-muted-foreground'
    : failed
      ? 'bg-status-overdue-surface text-status-overdue'
      : unsent.length > 0
        ? 'bg-status-upcoming-surface text-status-upcoming'
        : 'bg-status-ok-surface text-status-ok';

  const Icon = failed ? TriangleAlert : unsent.length > 0 ? CloudUpload : CloudCheck;
  const label = loading
    ? strings.driver.loading
    : unsent.length > 0
      ? strings.driver.unsentCount(unsent.length)
      : strings.driver.syncSynced;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${label}. ${strings.driver.openOutbox}`}
      data-testid="sync-badge"
      data-unsent={unsent.length}
      className={cn(
        'flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium',
        tone
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
      {label}
    </button>
  );
}
