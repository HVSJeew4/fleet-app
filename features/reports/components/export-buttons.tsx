import { Download } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { strings } from '@/lib/strings';

import { EXPORT_CAP } from '../list-queries';

/**
 * Excel and CSV export (spec FR-9, FR-7, EC-1). Plain links, so the browser
 * downloads the file the route returns. Disabled with no rows, and above the
 * cap with the reason shown — the route refuses those too.
 */
export function ExportButtons({
  exportPath,
  query,
  total,
}: {
  exportPath: string;
  query: string;
  total: number;
}) {
  const l = strings.reports.list;
  const disabled = total === 0 || total > EXPORT_CAP;

  const link = (format: 'xlsx' | 'csv', label: string, variant: 'default' | 'outline') =>
    disabled ? (
      <Button type="button" size="sm" variant={variant} disabled data-testid={`export-${format}`}>
        <Download aria-hidden />
        {label}
      </Button>
    ) : (
      <Button asChild size="sm" variant={variant}>
        <a href={`${exportPath}?format=${format}&${query}`} download data-testid={`export-${format}`}>
          <Download aria-hidden />
          {label}
        </a>
      </Button>
    );

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      {link('xlsx', l.exportXlsx, 'default')}
      {link('csv', l.exportCsv, 'outline')}
      {total > EXPORT_CAP ? (
        <p className="text-xs text-muted-foreground" data-testid="export-too-many">
          {l.tooMany(EXPORT_CAP)}
        </p>
      ) : null}
    </div>
  );
}
