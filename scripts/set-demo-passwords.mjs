#!/usr/bin/env node
/**
 * Give the seeded demo accounts a password so they can sign in.
 *
 * supabase/seed.sql creates the auth.users rows with NO password, on purpose:
 * a password written into a seed file is a password in the repository, and
 * from there it is a password in production. This script sets one afterwards,
 * from a value you supply, and never stores it.
 *
 * Usage:
 *     SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... \
 *       node scripts/set-demo-passwords.mjs '<password>'
 *
 * or set DEMO_PASSWORD instead of passing it as an argument, which keeps it
 * out of your shell history.
 *
 * This touches only the demo accounts seeded with @demo.invalid addresses.
 * It is for a POC with fabricated data. Do not point it at real accounts.
 */

import './load-env.mjs';
import process from 'node:process';

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;
const password = process.argv[2] ?? process.env.DEMO_PASSWORD;

if (!token || !ref) {
  console.error('SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF must be set.');
  process.exit(1);
}

if (!password) {
  console.error(
    'Give a password as the first argument, or set DEMO_PASSWORD.\n' +
      "  node scripts/set-demo-passwords.mjs '<password>'"
  );
  process.exit(1);
}

if (password.length < 12) {
  console.error('Use at least 12 characters. These accounts are reachable from the internet.');
  process.exit(1);
}

const endpoint = `https://api.supabase.com/v1/projects/${ref}/database/query`;

async function runSql(query) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const text = await response.text();
  if (!response.ok) {
    let detail = text;
    try {
      const parsed = JSON.parse(text);
      detail = parsed.message ?? parsed.error ?? text;
    } catch {
      // Not JSON; the raw body is the best message available.
    }
    throw new Error(`HTTP ${response.status}: ${detail}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// The Management API takes a SQL string with no parameter binding, so the
// password has to be embedded. Double every single quote, which is how a
// quote is escaped inside a Postgres literal, so a quote in the password
// cannot close the literal and run as SQL.
const literal = `'${password.replaceAll("'", "''")}'`;

const sql = `
  update auth.users
  set encrypted_password = extensions.crypt(${literal}, extensions.gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      updated_at         = now()
  where email like '%@demo.invalid';

  select p.email, p.role::text as role, p.is_active
  from profiles p
  join auth.users u on u.id = p.id
  where u.email like '%@demo.invalid'
  order by p.role, p.email;
`;

const rows = await runSql(sql);

if (!Array.isArray(rows) || rows.length === 0) {
  console.error('No demo accounts found. Has supabase/seed.sql been applied?');
  process.exit(1);
}

console.log(`Password set for ${rows.length} demo accounts:\n`);
for (const row of rows) {
  console.log(`  ${row.role.padEnd(14)} ${row.email}${row.is_active ? '' : '  (deactivated)'}`);
}
console.log('\nThe password is not recorded anywhere by this script.');
