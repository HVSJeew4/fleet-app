import { AlertLevelBadge } from '@/features/shared/status-badge';
import { Section } from '@/features/shared/section';
import { alertMessage, alertTitle } from '@/lib/domain/alert-text';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { ALERTS_PAGE_SIZE, openAlerts } from '../queries';
import { AckButton } from './ack-button';

/**
 * Open alerts for one vehicle.
 *
 * Change 002-vehicles-documents-detail / T13. Spec FR-25. Decision D4.
 *
 * Change 007 (FR-14): each unacknowledged row carries an Acknowledge button.
 *
 * `computedAt` comes from v_vehicle_summary.alerts_computed_at. An empty
 * alerts list means one of two very different things — nothing is wrong, or
 * nothing has looked — and until pg_cron arrives in change 005 the second is
 * the normal case. The line under the empty state is what tells them apart.
 */
export async function AlertsSection({
  vehicleId,
  computedAt,
}: {
  vehicleId: string;
  computedAt: string | null;
}) {
  const result = await openAlerts(vehicleId);

  return (
    <Section
      title={strings.vehicles.detail.alerts}
      result={result}
      limit={ALERTS_PAGE_SIZE}
      emptyMessage={
        computedAt === null
          ? strings.vehicles.detail.notEvaluatedHelp
          : strings.nav.noAlerts
      }
    >
      {(rows) => (
        <ul className="divide-y text-sm">
          {rows.map((a) => (
            <li key={a.id} data-testid="vehicle-alert-row" data-alert-id={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
              <AlertLevelBadge level={a.level} />
              <span className="font-medium">{alertTitle(a)}</span>
              {a.message === null ? null : (
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{alertMessage(a)}</span>
              )}
              <span className="ml-auto text-muted-foreground">{formatDate(a.created_at)}</span>
              {a.acknowledged_at === null ? <AckButton alertId={a.id} /> : null}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
