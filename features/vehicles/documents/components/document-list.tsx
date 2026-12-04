import { AlertLevelBadge } from '@/features/vehicles/components/status-badge';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';
import type { VehicleDocumentRow } from '@/lib/db';

import { DocumentDialog } from './document-dialog';

/**
 * A vehicle's documents: what covers it now, and what covered it before.
 *
 * Change 002-vehicles-documents-detail / T12. Spec FR-15, FR-16. Decisions
 * D2, D3, D4.
 *
 * The badge beside each document is `level`, computed by fn_document_level
 * inside v_vehicle_documents (migration 0010). It is not worked out here.
 * That is the point of the view: the colour a person sees and the alert the
 * database raises come from the same comparison against the same threshold in
 * the settings table, so they cannot drift apart (CLAUDE.md rule 3).
 *
 * Superseded documents are collapsed rather than dropped. They are evidence
 * the vehicle was covered on a date, and under D2 they accumulate on purpose —
 * so the page has to show them without letting last year's expired insurance
 * shout at the reader. A <details> element is the whole of that: closed by
 * default, no JavaScript, and still findable.
 */

function DocumentRow({
  document,
  vehicleId,
  mayWrite,
  superseded = false,
}: {
  document: VehicleDocumentRow;
  vehicleId: string;
  mayWrite: boolean;
  superseded?: boolean;
}) {
  const type = document.doc_type;
  const label = type === null ? strings.documents.docType.other : strings.documents.docType[type];

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3 last:border-b-0">
      <div className="min-w-40">
        <p className="text-sm font-medium">{label}</p>
        {document.provider === null ? null : (
          <p className="text-xs text-muted-foreground">{document.provider}</p>
        )}
      </div>

      <div className="min-w-40 text-sm">
        {document.expiry_date === null ? (
          <span className="text-muted-foreground">{strings.documents.noExpiry}</span>
        ) : (
          <span>
            {strings.documents.expiresOn.replace('{date}', formatDate(document.expiry_date))}
          </span>
        )}
      </div>

      {/* Spec EC-05: no expiry recorded is unknown, not ok, so the badge says
          so in grey rather than rendering green. */}
      <AlertLevelBadge
        level={document.level}
        unrecordedLabel={strings.documents.noExpiry}
      />

      {document.reference_no === null ? null : (
        <span className="text-xs text-muted-foreground">{document.reference_no}</span>
      )}

      {mayWrite ? (
        <div className="ml-auto flex gap-2">
          {superseded ? null : (
            <DocumentDialog
              vehicleId={vehicleId}
              docType={type ?? undefined}
              label={strings.documents.renew}
              explain={strings.documents.renewExplain}
            />
          )}
          <DocumentDialog
            vehicleId={vehicleId}
            document={document}
            label={strings.documents.edit}
            variant="ghost"
          />
        </div>
      ) : null}
    </div>
  );
}

export function DocumentList({
  vehicleId,
  current,
  superseded,
  mayWrite,
}: {
  vehicleId: string;
  current: VehicleDocumentRow[];
  superseded: VehicleDocumentRow[];
  mayWrite: boolean;
}) {
  if (current.length === 0 && superseded.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{strings.documents.empty}</p>
        {mayWrite ? (
          <DocumentDialog
            vehicleId={vehicleId}
            label={strings.documents.add}
            variant="default"
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {current.map((d) => (
        <DocumentRow key={d.id} document={d} vehicleId={vehicleId} mayWrite={mayWrite} />
      ))}

      {superseded.length === 0 ? null : (
        <details className="mt-3 border-t pt-3">
          <summary className="cursor-pointer text-sm text-muted-foreground">
            {strings.documents.showSuperseded.replace('{count}', String(superseded.length))}
          </summary>
          <div className="mt-2 opacity-75">
            {superseded.map((d) => (
              <DocumentRow
                key={d.id}
                document={d}
                vehicleId={vehicleId}
                mayWrite={mayWrite}
                superseded
              />
            ))}
          </div>
        </details>
      )}

      {mayWrite ? (
        <div className="mt-3">
          <DocumentDialog vehicleId={vehicleId} label={strings.documents.add} />
        </div>
      ) : null}
    </div>
  );
}
