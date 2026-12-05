/**
 * Load .env.local into process.env, the way the rest of the project implies.
 *
 * Next.js reads .env.local by itself. Plain Node scripts do not — so putting
 * SUPABASE_ACCESS_TOKEN in .env.local and running `npm run db:test` failed
 * with "must be set", pointing at the one file where the value actually was.
 * Importing this module for its side effect is what closes that gap.
 *
 * Precedence matches `node --env-file`: a variable already in the environment
 * wins over the file. So an explicit
 *
 *     $env:SUPABASE_ACCESS_TOKEN = '...'      (PowerShell)
 *     export SUPABASE_ACCESS_TOKEN='...'      (bash)
 *
 * still overrides .env.local for a one-off run against another project, and
 * CI — which sets real environment variables and ships no .env.local — is
 * unaffected either way.
 *
 * Usage: `import './load-env.mjs';` as the first import of a script.
 */

import process from 'node:process';

for (const file of ['.env.local', '.env']) {
  try {
    process.loadEnvFile(file);
  } catch {
    // Absent or unreadable. Both are ordinary: CI has neither, and a
    // contributor may export the variables instead. The script that imported
    // this still checks for what it needs and says so plainly.
  }
}
