import { describe, expect, it } from 'vitest';

import { buildTemplate } from './template';
import { checkZip, MAX_ENTRIES, MAX_UNCOMPRESSED_BYTES } from './zip-guard';

/** Change 010 / T4. Spec FR-4. Design D2 step 3. */

/** A zip with only a central directory, declaring the given uncompressed sizes. */
function fakeZip(sizes: number[]): Uint8Array {
  const cd: number[] = [];
  const u16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];
  const u32 = (n: number) => [
    n & 0xff,
    (n >>> 8) & 0xff,
    (n >>> 16) & 0xff,
    (n >>> 24) & 0xff,
  ];
  for (const size of sizes) {
    cd.push(
      ...u32(0x02014b50),
      ...new Array<number>(20).fill(0),
      ...u32(size),
      ...u16(1),
      ...u16(0),
      ...u16(0),
    );
    cd.push(...new Array<number>(12).fill(0), 0x61); // rest of header, then a 1-byte name
  }
  const eocd = [
    ...u32(0x06054b50),
    0,
    0,
    0,
    0,
    ...u16(sizes.length),
    ...u16(sizes.length),
    ...u32(cd.length),
    ...u32(0),
    0,
    0,
  ];
  return Uint8Array.from([...cd, ...eocd]);
}

describe('checkZip', () => {
  it('passes the real template', () => {
    const r = checkZip(new Uint8Array(buildTemplate()));
    expect(r.ok).toBe(true);
  });

  it('passes a small declared size', () => {
    expect(checkZip(fakeZip([1000, 2000]))).toEqual({
      ok: true,
      entries: 2,
      uncompressed: 3000,
    });
  });

  it('refuses a zip that inflates past the cap', () => {
    expect(checkZip(fakeZip([MAX_UNCOMPRESSED_BYTES, 1]))).toEqual({
      ok: false,
      reason: 'too_large',
    });
  });

  it('refuses too many entries', () => {
    expect(checkZip(fakeZip(new Array<number>(MAX_ENTRIES + 1).fill(1)))).toEqual({
      ok: false,
      reason: 'too_many_entries',
    });
  });

  it('refuses something that is not a zip', () => {
    expect(
      checkZip(new TextEncoder().encode('registration,make\nGA101,Iveco\n')),
    ).toEqual({
      ok: false,
      reason: 'not_zip',
    });
    expect(checkZip(new Uint8Array(0))).toEqual({ ok: false, reason: 'not_zip' });
  });
});
