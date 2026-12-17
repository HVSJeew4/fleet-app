import { AlertLevelBadge } from '@/features/shared/status-badge';
import { Section } from '@/features/shared/section';
import { serviceTypeLabel } from '@/lib/domain/service-type';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { SERVICES_LIMIT, vehicleServices, type VehicleService } from '../queries';

/**
 * A vehicle's service schedule (FR-13): one row per rule that applies, with
 * the level recalc_service_status computed. Nothing is recomputed here.
 *
 * Change 007-service-rules-alerts / T5. Design D11.
 */

const km = (n: number | null) => (n === null ? null : `${n.toLocaleString('en-GB')} km`);

function joinParts(parts: (string | null)[]): string {
  const present = parts.filter((p): p is string => p !== null && p !== '—');
  return present.length === 0 ? '—' : present.join(' · ');
}

function interval(s: VehicleService): string {
  const t = strings.services;
  return [
    s.interval_km === null ? null : t.everyKm(s.interval_km.toLocaleString('en-GB')),
    s.interval_months === null ? null : t.everyMonths(s.interval_months),
  ]
    .filter((p): p is string => p !== null)
    .join(t.or);
}

export async function ServicesSection({ vehicleId }: { vehicleId: string }) {
  const result = await vehicleServices(vehicleId);
  const t = strings.services;

  return (
    <Section title={t.title} result={result} limit={SERVICES_LIMIT} emptyMessage={t.empty}>
      {(rows) => (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="services-table">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">{t.service}</th>
                <th className="py-2 pr-3 font-medium">{t.interval}</th>
                <th className="py-2 pr-3 font-medium">{t.lastDone}</th>
                <th className="py-2 pr-3 font-medium">{t.nextDue}</th>
                <th className="py-2 font-medium">{t.level}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((s) => (
                <tr key={s.id} data-testid="service-row" data-service={s.service_type}>
                  <td className="py-2 pr-3 font-medium">{serviceTypeLabel(s.service_type)}</td>
                  <td className="py-2 pr-3">{interval(s)}</td>
                  <td className="py-2 pr-3">{joinParts([formatDate(s.last_done_date), km(s.last_done_km)])}</td>
                  <td className="py-2 pr-3">{joinParts([formatDate(s.next_due_date), km(s.next_due_km)])}</td>
                  <td className="py-2">
                    <AlertLevelBadge level={s.level} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
