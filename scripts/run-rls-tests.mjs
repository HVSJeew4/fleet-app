#!/usr/bin/env node
/**
 * Run the pgTAP RLS suite in supabase/tests/ against the linked Supabase
 * project, over the Management API.
 *
 * Why this exists: the same reason as scripts/apply-sql.mjs. This machine
 * cannot reach the project's Postgres port, so `supabase test db` — which
 * speaks the Postgres wire protocol — cannot run here. Prefer it where it
 * works; this is a workaround for a network limit, not a replacement.
 *
 * Two things have to be arranged that `supabase test db` would handle itself.
 *
 * 1. The API returns only the LAST row-returning statement of a script. pgTAP
 *    emits one row of TAP text per assertion, so every assertion but the last
 *    would be thrown away. Each is therefore captured into a temp table, and
 *    the script selects that table before its ROLLBACK — which still discards
 *    the fixtures, so the demo data survives a test run.
 *
 * 2. The helpers are defined in 010_helpers.sql inside its own begin/rollback,
 *    so they are gone by the time 020 runs. They are extracted and created
 *    once, committed, before any suite file runs.
 *
 * Usage:
 *     SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... \
 *       node scripts/run-rls-tests.mjs [file.sql ...]
 *
 * Exits non-zero if any assertion fails.
 */

import './load-env.mjs';
import { readFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;

if (!token || !ref) {
  console.error('SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF must be set.');
  process.exit(1);
}

const endpoint = `https://api.supabase.com/v1/projects/${ref}/database/query`;

async function runSql(sql) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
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

/**
 * Split SQL into statements on top-level semicolons.
 *
 * This has to understand dollar quoting ($$ ... $$, $tag$ ... $tag$), because
 * the suite hands whole statements to lives_ok() and throws_ok() that way and
 * function bodies are dollar-quoted too.
 */
function splitStatements(sql) {
  const statements = [];
  let start = 0;
  let i = 0;

  while (i < sql.length) {
    const two = sql.slice(i, i + 2);

    if (two === '--') {
      const newline = sql.indexOf('\n', i);
      i = newline === -1 ? sql.length : newline + 1;
      continue;
    }

    if (two === '/*') {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? sql.length : end + 2;
      continue;
    }

    if (sql[i] === "'") {
      i += 1;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (sql[i] === '$') {
      const tag = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i));
      if (tag) {
        const close = sql.indexOf(tag[0], i + tag[0].length);
        i = close === -1 ? sql.length : close + tag[0].length;
        continue;
      }
    }

    if (sql[i] === ';') {
      statements.push(sql.slice(start, i + 1));
      start = i + 1;
      i += 1;
      continue;
    }

    i += 1;
  }

  const tail = sql.slice(start).trim();
  if (tail !== '') statements.push(tail);
  return statements;
}

/** The statement with its leading comments and whitespace stripped. */
function code(statement) {
  return statement.replace(/^(\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)+/, '');
}

// pgTAP assertions return TAP text, which must be captured rather than lost.
const TAP_CALL =
  /^select\s+(\*\s+from\s+)?(plan|ok|is|isnt|lives_ok|throws_ok|pass|fail|matches|cmp_ok|is_empty|finish)\s*\(/i;

/** Rewrite one suite file so every TAP line survives into the final result. */
function instrument(sql) {
  const out = [];

  for (const statement of splitStatements(sql)) {
    const body = code(statement);

    if (/^begin\s*;/i.test(body)) {
      out.push(statement);
      // pgtap lives in extensions, the helpers in tests.
      out.push('set local search_path = public, extensions, tests, pg_catalog;');
      out.push('create temp table tap_out (seq serial, line text) on commit drop;');
      // The suite spends most of its time as authenticated or anon, and those
      // roles have to be able to record their own results.
      out.push('grant insert, select on tap_out to authenticated, anon;');
      out.push('grant usage, select on sequence tap_out_seq_seq to authenticated, anon;');
      continue;
    }

    if (/^rollback\s*;/i.test(body)) {
      // The suite ends still impersonating someone; read the results as us.
      out.push('reset role;');
      out.push('select line from tap_out order by seq;');
      out.push(statement);
      continue;
    }

    if (TAP_CALL.test(body)) {
      const lead = statement.slice(0, statement.length - body.length);
      out.push(`${lead}insert into tap_out (line) ${body}`);
      continue;
    }

    out.push(statement);
  }

  return out.join('\n');
}

/** Pull the tests.* helper definitions out of 010 so they outlive its rollback. */
function extractHelpers(sql) {
  return splitStatements(sql)
    .filter((statement) => /^create\s+or\s+replace\s+function\s+tests\./i.test(code(statement)))
    .join('\n\n');
}

const dir = 'supabase/tests';
const files =
  process.argv.length > 2
    ? process.argv.slice(2)
    : readdirSync(dir)
        .filter((f) => f.endsWith('.sql'))
        .sort()
        .map((f) => path.join(dir, f));

// ---------------------------------------------------------------------------
// Setup, committed: pgtap, the tests schema, and the helper functions.
// ---------------------------------------------------------------------------
const helperSource = await readFile(path.join(dir, '010_helpers.sql'), 'utf8');

process.stdout.write('SETUP pgtap + tests schema + helpers ... ');
await runSql(
  'create extension if not exists pgtap with schema extensions;\n' +
    'create schema if not exists tests;\n'
);
await runSql(
  `set search_path = public, extensions, tests, pg_catalog;\n${extractHelpers(helperSource)}`
);
// visible_count() must run AS the impersonated role, so it is not security
// definer and the role needs its own reach into the tests schema.
await runSql(
  'grant usage on schema tests to authenticated, anon;\n' +
    'grant execute on all functions in schema tests to authenticated, anon;\n'
);
console.log('ok');

// ---------------------------------------------------------------------------
// Run each suite file and parse its TAP output.
// ---------------------------------------------------------------------------
let totalPass = 0;
let totalFail = 0;
const failures = [];

for (const file of files) {
  const sql = await readFile(file, 'utf8');
  const name = path.basename(file);
  console.log(`\n-- ${name} ${'-'.repeat(Math.max(0, 52 - name.length))}`);

  let rows;
  try {
    rows = await runSql(instrument(sql));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(`  ERROR  ${message}`);
    totalFail += 1;
    failures.push(`${name}: ${message}`);
    continue;
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    console.log('  (no TAP output)');
    continue;
  }

  for (const row of rows) {
    for (const tap of String(row.line ?? '').split('\n')) {
      if (tap.trim() === '') continue;

      if (/^ok\s/.test(tap)) {
        totalPass += 1;
        console.log(`  PASS  ${tap.replace(/^ok\s+\d+\s*-?\s*/, '')}`);
      } else if (/^not ok\s/.test(tap)) {
        totalFail += 1;
        console.log(`  FAIL  ${tap.replace(/^not ok\s+\d+\s*-?\s*/, '')}`);
        failures.push(`${name}: ${tap}`);
      } else if (/^#/.test(tap)) {
        console.log(`        ${tap.replace(/^#\s?/, '')}`);
      } else {
        console.log(`  ${tap}`);
      }
    }
  }
}

console.log(`\n${'='.repeat(56)}`);
console.log(`  passed ${totalPass}   failed ${totalFail}`);

if (failures.length > 0) {
  console.log('\nFailures:');
  for (const failure of failures) console.log(`  - ${failure}`);
}

process.exit(totalFail > 0 ? 1 : 0);
