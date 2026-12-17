import { strings } from '@/lib/strings';

import { serviceTypeLabel } from './service-type';

/**
 * Readable alert title and message, for display only.
 *
 * Change 010-excel-import-demo-polish, verify finding 1 (AC-11).
 *
 * The database writes service-due and document-expiry alerts as
 * `"<key> <level>"`, for example `engine_oil overdue` or `road_tax expired`
 * (0004_functions.sql, 0010, 0018). This reads the key back as its label, so
 * the UI shows "Engine oil overdue" and "Road tax expired". The stored text is
 * left alone. Text that does not match that shape is shown unchanged.
 */
type AlertText = { alert_type: string; title: string; message?: string | null };

const LEVELS = new Set(Object.keys(strings.alertLevel));

function keyLabel(alertType: string, key: string): string | null {
  if (alertType === 'service_due') return serviceTypeLabel(key);
  if (alertType === 'document_expiry') {
    const docTypes: Record<string, string> = strings.documents.docType;
    return docTypes[key] ?? serviceTypeLabel(key);
  }
  return null;
}

export function alertTitle(alert: AlertText): string {
  const cut = alert.title.lastIndexOf(' ');
  if (cut <= 0) return alert.title;
  const key = alert.title.slice(0, cut);
  const level = alert.title.slice(cut + 1);
  if (!LEVELS.has(level)) return alert.title;
  const label = keyLabel(alert.alert_type, key);
  return label === null || label === '' ? alert.title : `${label} ${level}`;
}

/** The service-due message starts with the same key: `engine_oil due at …`. */
export function alertMessage(alert: AlertText): string | null {
  const message = alert.message ?? null;
  if (message === null || alert.alert_type !== 'service_due') return message;
  const cut = message.indexOf(' ');
  if (cut <= 0) return message;
  const label = serviceTypeLabel(message.slice(0, cut));
  return label === '' ? message : label + message.slice(cut);
}
