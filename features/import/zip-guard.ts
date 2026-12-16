/**
 * Zip-bomb bound for an uploaded .xlsx, checked before SheetJS reads it.
 *
 * Change 010-excel-import-demo-polish / T4. Spec FR-4. Design D2 step 3.
 *
 * An .xlsx is a zip, and SheetJS inflates every part it needs, so a 2 MB file
 * can expand to gigabytes. `sheetRows` only stops row parsing. This reads the
 * zip's central directory and sums the uncompressed sizes it declares.
 *
 * Residual risk, accepted: a hand-made zip can declare smaller sizes than its
 * data inflates to. The 2 MB upload cap bounds that (deflate tops out near
 * 1:1000), and the import is Fleet Manager only.
 */

export const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
export const MAX_ENTRIES = 200;

const EOCD_SIG = 0x06054b50;
const CDH_SIG = 0x02014b50;
const EOCD_MIN = 22;
const MAX_COMMENT = 0xffff;

export type ZipCheck =
  | { ok: true; entries: number; uncompressed: number }
  | { ok: false; reason: 'not_zip' | 'too_large' | 'too_many_entries' };

export function checkZip(bytes: Uint8Array): ZipCheck {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = bytes.byteLength;
  if (len < EOCD_MIN) return { ok: false, reason: 'not_zip' };

  // The End of Central Directory record is in the last 22 + 65535 bytes.
  let eocd = -1;
  for (let i = len - EOCD_MIN; i >= Math.max(0, len - EOCD_MIN - MAX_COMMENT); i--) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return { ok: false, reason: 'not_zip' };

  const entries = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  // 0xFFFF / 0xFFFFFFFF mean Zip64, which no spreadsheet this small needs.
  if (entries === 0xffff || cdOffset === 0xffffffff || cdOffset + cdSize > eocd) {
    return { ok: false, reason: 'not_zip' };
  }
  if (entries > MAX_ENTRIES) return { ok: false, reason: 'too_many_entries' };

  let p = cdOffset;
  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (p + 46 > eocd || view.getUint32(p, true) !== CDH_SIG)
      return { ok: false, reason: 'not_zip' };
    const size = view.getUint32(p + 24, true);
    if (size === 0xffffffff) return { ok: false, reason: 'not_zip' };
    total += size;
    if (total > MAX_UNCOMPRESSED_BYTES) return { ok: false, reason: 'too_large' };
    p +=
      46 +
      view.getUint16(p + 28, true) +
      view.getUint16(p + 30, true) +
      view.getUint16(p + 32, true);
  }
  return { ok: true, entries, uncompressed: total };
}
