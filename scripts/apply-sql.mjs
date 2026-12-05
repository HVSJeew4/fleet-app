#!/usr/bin/env node
/**
 * Apply a SQL file to the linked Supabase project over the Management API.
 *
 * Why this exists: this machine cannot reach the project's Postgres port.
 * The direct host (db.<ref>.supabase.co) resolves IPv6-only and times out,
 * and both poolers terminate the connection — so `supabase db push`, which
 * speaks the Postgres wire protocol, cannot run here. The Management API
 * executes SQL over plain HTTPS, which does work.
 *
 * This is a workaround for a network limitation, not a replacement for the
 * Supabase CLI. On a machine with working Postgres connectivity, prefer:
 *
 *     supabase db push
 *
 * Usage:
 *     SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... \
 *       node scripts/apply-sql.mjs <file.sql> [...]
 *
 * Each file is sent as ONE request, so it runs in a single implicit
 * transaction: a file either applies completely or not at all. That matters
 * for migrations that create a type and then a table using it.
 */

import './load-env.mjs';
import { readFile } from 'node:fs/promises';
import process from 'node:process';

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;
const files = process.argv.slice(2);

if (!token || !ref) {
  console.error('SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF must be set.');
  process.exit(1);
}

if (files.length === 0) {
  console.error('Usage: node scripts/apply-sql.mjs <file.sql> [...]');
  process.exit(1);
}

const endpoint = `https://api.supabase.com/v1/projects/${ref}/database/query`;

/** Run one SQL string. Returns the parsed rows, or throws with the server's message. */
async function runSql(sql) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: sql }),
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

let failed = false;

for (const file of files) {
  const sql = await readFile(file, 'utf8');

  // An empty or comment-only file would otherwise report a confusing error.
  if (sql.replace(/--.*$/gm, '').trim() === '') {
    console.log(`SKIP  ${file} (no statements)`);
    continue;
  }

  process.stdout.write(`APPLY ${file} ... `);

  try {
    const rows = await runSql(sql);
    console.log('ok');

    // A migration returns nothing; a SELECT returns rows. Print them, so this
    // script doubles as a query tool on a machine where psql cannot connect.
    if (Array.isArray(rows) && rows.length > 0) {
      console.table(rows);
    }
  } catch (error) {
    console.log('FAILED');
    console.error(`\n  ${error instanceof Error ? error.message : String(error)}\n`);
    failed = true;
    // Stop at the first failure: migrations are ordered, and applying 0005
    // after 0004 failed would produce a second, misleading error.
    break;
  }
}

process.exit(failed ? 1 : 0);
