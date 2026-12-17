import 'server-only';

import type { UserRole } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';

/**
 * The people the caller may see. Change 010 / T9. Spec FR-17.
 *
 * RLS (0007): the Owner sees everyone, a Fleet Manager everyone but Owners.
 */
export interface UserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
}

const ROLE_ORDER: Record<UserRole, number> = {
  owner: 0,
  fleet_manager: 1,
  editor: 2,
  driver: 3,
};

export async function listUsers(): Promise<UserRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, role, is_active')
    .order('full_name');
  if (error) throw error;
  return data
    .map((p) => ({
      id: p.id,
      fullName: p.full_name,
      email: p.email,
      phone: p.phone,
      role: p.role,
      isActive: p.is_active,
    }))
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
}
