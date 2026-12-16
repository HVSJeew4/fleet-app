import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * The service-role key stays in one server-only file.
 *
 * Change 010-excel-import-demo-polish / T10. Spec NFR-1, AC-13. CLAUDE.md
 * rule 6: "Never expose the service role key to the client. Use it only in
 * server code."
 *
 * A grep, deliberately blunt: any code outside lib/supabase/admin.ts that
 * reads the key, names it as NEXT_PUBLIC_, or imports the admin client fails
 * here. A new legitimate importer must be added to ALLOWED_IMPORTERS on
 * purpose, in review.
 */

const ROOT = process.cwd();
const DIRS = ['app', 'features', 'components', 'lib', 'offline'];
const ADMIN = 'lib/supabase/admin.ts';
const ALLOWED_IMPORTERS: readonly string[] = [];
const SELF = relative(ROOT, __filename).split(sep).join('/');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

const files = [...DIRS.flatMap((d) => sourceFiles(join(ROOT, d))), join(ROOT, 'proxy.ts')]
  .map((p) => relative(ROOT, p).split(sep).join('/'))
  .filter((p) => p !== SELF);

/** Source with comments removed, so a doc comment may name the key. */
function code(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

describe('service-role key (NFR-1)', () => {
  it('scans the app', () => {
    expect(files).toContain(ADMIN);
    expect(files.length).toBeGreaterThan(50);
  });

  it('is read only in lib/supabase/admin.ts', () => {
    const readers = files.filter((f) => /SERVICE_ROLE/.test(code(f)));
    expect(readers).toEqual([ADMIN]);
  });

  it('is never public', () => {
    expect(files.filter((f) => /NEXT_PUBLIC_[A-Z_]*SERVICE/.test(code(f)))).toEqual([]);
  });

  it('keeps the admin client server-only', () => {
    expect(readFileSync(join(ROOT, ADMIN), 'utf8')).toMatch(/^import 'server-only';/);
  });

  it('is imported by nobody outside the allowed list, and never by a client component', () => {
    const importers = files.filter((f) =>
      /['"]@\/lib\/supabase\/admin['"]|['"][./]+supabase\/admin['"]/.test(code(f)),
    );
    expect(importers).toEqual(ALLOWED_IMPORTERS);
    for (const f of importers) expect(code(f)).not.toMatch(/^\s*['"]use client['"]/);
  });
});
