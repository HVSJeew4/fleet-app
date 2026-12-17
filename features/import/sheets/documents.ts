import { DOC_TYPES } from '@/features/vehicles/documents/schema';
import { strings } from '@/lib/strings';

import { listValues, type SheetDef } from '../types';

const h = strings.import.columns.documents;

export const documentsSheet: SheetDef = {
  key: 'documents',
  name: strings.import.sheets.documents,
  columns: [
    {
      key: 'registration_no',
      header: h.registration_no,
      required: true,
      kind: 'text',
      max: 32,
      help: strings.import.help.registration_no_history,
    },
    {
      key: 'doc_type',
      header: h.doc_type,
      required: true,
      kind: 'list',
      values: listValues(DOC_TYPES, strings.documents.docType),
    },
    { key: 'provider', header: h.provider, required: false, kind: 'text', max: 200 },
    {
      key: 'reference_no',
      header: h.reference_no,
      required: false,
      kind: 'text',
      max: 200,
    },
    { key: 'issue_date', header: h.issue_date, required: false, kind: 'date' },
    { key: 'expiry_date', header: h.expiry_date, required: false, kind: 'date' },
    { key: 'notes', header: h.notes, required: false, kind: 'text', max: 2000 },
  ],
};
