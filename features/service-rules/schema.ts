import { z } from 'zod';

/**
 * The service rule form.
 *
 * Change 007-service-rules-alerts / T4. Spec FR-16, AC-11.
 *
 * One schema for the form and the action (CLAUDE.md rule 4). The database
 * still holds the last word: service_rules_scope_ck, service_rules_has_interval_ck
 * and the two unique indexes (0002).
 */

export const RULE_SCOPES = ['type', 'vehicle'] as const;

export const SERVICE_TYPE_PATTERN = /^[a-z][a-z0-9_]{1,59}$/;

/** "Engine oil " -> "engine_oil". The stored form is what maintenance records match. */
export function normaliseServiceType(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_');
}

const blankToNull = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '') ? null : v;

const optionalInt = (max: number, message: string) =>
  z.preprocess(
    blankToNull,
    z.coerce
      .number({ error: message })
      .finite(message)
      .int(message)
      .min(1, message)
      .max(max, message)
      .nullable()
  );

export const serviceRuleSchema = z
  .object({
    scope: z.enum(RULE_SCOPES, { error: 'Choose what the rule applies to.' }),
    vehicle_type: z.preprocess(blankToNull, z.string().trim().max(60).nullable()),
    vehicle_id: z.preprocess(blankToNull, z.guid('Choose a vehicle.').nullable()),
    service_type: z
      .string({ error: 'Enter a service type.' })
      .transform(normaliseServiceType)
      .pipe(
        z
          .string()
          .regex(
            SERVICE_TYPE_PATTERN,
            'Use 2–60 lowercase letters, digits or underscores, starting with a letter.'
          )
      ),
    interval_km: optionalInt(2_000_000, 'Enter whole kilometres between 1 and 2,000,000.'),
    interval_months: optionalInt(120, 'Enter whole months between 1 and 120.'),
    is_active: z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean()),
  })
  .superRefine((v, ctx) => {
    if (v.scope === 'type' && v.vehicle_type === null) {
      ctx.addIssue({ code: 'custom', path: ['vehicle_type'], message: 'Choose a vehicle type.' });
    }
    if (v.scope === 'vehicle' && v.vehicle_id === null) {
      ctx.addIssue({ code: 'custom', path: ['vehicle_id'], message: 'Choose a vehicle.' });
    }
    if (v.interval_km === null && v.interval_months === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['interval_km'],
        message: 'Enter a kilometre interval, a month interval, or both.',
      });
    }
  })
  // Exactly one scope column reaches the database (service_rules_scope_ck).
  .transform(({ scope, vehicle_type, vehicle_id, ...rest }) => ({
    ...rest,
    vehicle_type: scope === 'type' ? vehicle_type : null,
    vehicle_id: scope === 'vehicle' ? vehicle_id : null,
  }));

export type ServiceRuleInput = z.infer<typeof serviceRuleSchema>;

const RULE_FIELDS = [
  'scope',
  'vehicle_type',
  'vehicle_id',
  'service_type',
  'interval_km',
  'interval_months',
  'is_active',
] as const;

export type RuleField = (typeof RULE_FIELDS)[number];
export type RuleFieldErrors = Partial<Record<RuleField, string>>;

export function serviceRuleFromFormData(fd: FormData): Record<string, unknown> {
  return Object.fromEntries(RULE_FIELDS.map((f) => [f, fd.get(f) ?? undefined]));
}

export interface RuleFormState {
  error?: string;
  fieldErrors?: RuleFieldErrors;
}
