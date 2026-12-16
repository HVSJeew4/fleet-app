// Writes docs/samples/import-sample.xlsx from docs/samples/import-sample.json
// (change 010, spec FR-15, design D9). The generator is a Vitest file because
// Vitest already resolves the @/ aliases; this only sets its switch, the same
// way on Windows and elsewhere.
import { spawnSync } from 'node:child_process';

const r = spawnSync('npx', ['vitest', 'run', 'features/import/sample.gen.test.ts'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, WRITE_IMPORT_SAMPLE: '1' },
});
process.exit(r.status ?? 1);
