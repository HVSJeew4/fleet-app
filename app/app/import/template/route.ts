import { requireRole } from '@/lib/auth';

import { buildTemplate, TEMPLATE_FILE_NAME } from '@/features/import/template';

/**
 * The import template. Change 010 / T5. Spec FR-3, AC-2.
 *
 * Fleet Manager only, like the upload. It holds no data: headers, and the
 * allowed values from lib/strings.ts.
 */
export async function GET() {
  await requireRole(['fleet_manager']);
  return new Response(new Uint8Array(buildTemplate()), {
    status: 200,
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${TEMPLATE_FILE_NAME}"`,
      'cache-control': 'no-store',
    },
  });
}
