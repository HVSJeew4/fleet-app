'use client';

import { useState, useTransition } from 'react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { strings } from '@/lib/strings';

/**
 * The reports home's vehicle choice (FR-7). The report page opens on the
 * default range; its own filter changes the dates.
 */
export function VehiclePicker({ vehicles }: { vehicles: { id: string; registration_no: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [vehicle, setVehicle] = useState('');
  const r = strings.reports;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={vehicle} onValueChange={setVehicle}>
        <SelectTrigger className="w-52" aria-label={r.pickVehicle} data-testid="report-vehicle">
          <SelectValue placeholder={r.pickVehiclePlaceholder} />
        </SelectTrigger>
        <SelectContent>
          {vehicles.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.registration_no}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        size="sm"
        disabled={vehicle === '' || pending}
        onClick={() => startTransition(() => router.push(`/app/reports/vehicles/${vehicle}` as Route))}
        data-testid="report-open"
      >
        {r.open}
      </Button>
    </div>
  );
}
