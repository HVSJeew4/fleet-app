'use client';

import { Printer } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { strings } from '@/lib/strings';

/** Prints the report (FR-8). The console chrome and the filters are print:hidden. */
export function PrintButton() {
  return (
    <Button type="button" variant="outline" size="sm" className="print:hidden" onClick={() => window.print()}>
      <Printer aria-hidden />
      {strings.reports.vehicle.print}
    </Button>
  );
}
