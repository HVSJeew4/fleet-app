#!/usr/bin/env node
/**
 * Regenerate lib/database.types.ts from the remote Supabase project.
 *
 * Replaces the shell one-liner this script used to be:
 *
 *   supabase gen types typescript --remote=$SUPABASE_PROJECT_REF > lib/database.types.ts
 *
 * which had two faults that only showed on Windows, and showed together.
 * npm runs scripts through cmd.exe there, where `$SUPABASE_PROJECT_REF` is not
 * a variable but four-and-a-bit literal characters -- so the CLI looked for a
 * branch of that name, failed, and printed a JSON error. The `>` had already
 * truncated the file, so the error landed in lib/database.types.ts in place of
 * 1402 lines of types, and the next typecheck reported the whole schema
 * missing rather than the one thing that was wrong.
 *
 * So: read the ref in Node, where process.env works the same everywhere, and
 * write the file only once the output actually looks like generated types.
 *
 * Usage: SUPABASE_PROJECT_REF=<ref> SUPABASE_ACCESS_TOKEN=<token> npm run gen:types:remote
 */

import './load-env.mjs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const OUT = 'lib/database.types.ts';

const ref = process.env.SUPABASE_PROJECT_REF;
if (!ref) {
  console.error('SUPABASE_PROJECT_REF must be set (the project ref, e.g. abcdefghijklmnop).');
  process.exit(1);
}
if (!/^[a-z]{20}$/.test(ref)) {
  console.error(`SUPABASE_PROJECT_REF does not look like a project ref: ${ref}`);
  process.exit(1);
}
if (!process.env.SUPABASE_ACCESS_TOKEN) {
  console.error('SUPABASE_ACCESS_TOKEN must be set.');
  process.exit(1);
}

// Run the CLI's own entry point under this Node, rather than going through
// npx. No shell is involved, so the ref is an argument and never a fragment of
// a command line; and on Windows there is no npx.cmd, which Node refuses to
// spawn without a shell anyway.
const cli = createRequire(import.meta.url).resolve('supabase/dist/supabase.js');

const result = spawnSync(
  process.execPath,
  [cli, 'gen', 'types', 'typescript', `--remote=${ref}`, '--schema', 'public'],
  { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }
);

if (result.error) {
  console.error(`Could not run the Supabase CLI: ${result.error.message}`);
  process.exit(1);
}

const out = result.stdout ?? '';

// The CLI exits 0 and prints a JSON error object for some failures, so the
// exit code alone is not enough to trust what came back.
if (result.status !== 0 || !out.startsWith('export type Json')) {
  console.error('Type generation failed -- lib/database.types.ts was NOT touched.');
  if (result.stderr) console.error(result.stderr.trim());
  if (out) console.error(out.slice(0, 500));
  process.exit(1);
}

writeFileSync(OUT, out);
console.log(`ok: wrote ${OUT} (${out.split('\n').length} lines) from project ${ref}`);
