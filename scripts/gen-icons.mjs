#!/usr/bin/env node
/**
 * Generate the driver PWA icons (public/icons/icon-192.png, icon-512.png).
 *
 * Change 005-driver-trips-offline / T6. Spec FR-19.
 *
 * Plain placeholder icons: a light truck silhouette on the dark app
 * background, drawn inside the central 60% so it survives maskable cropping.
 * No image library: an RGBA PNG is a signature, an IHDR chunk, zlib-deflated
 * scanlines in IDAT, and an IEND chunk, all of which node core can write.
 *
 * Usage: node scripts/gen-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

/** Matches BROWSER_THEME_COLORS.dark in lib/theme.ts. */
const BACKGROUND = [0x12, 0x14, 0x18, 0xff];
const FOREGROUND = [0xf5, 0xf6, 0xf8, 0xff];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Is (x, y), in units of the icon size (0..1), part of the truck? */
function isTruck(x, y) {
  const inRect = (x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1;
  const inCircle = (cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  const trailer = inRect(0.22, 0.34, 0.58, 0.6);
  const cab = inRect(0.6, 0.42, 0.78, 0.6);
  const windowCutout = inRect(0.64, 0.45, 0.75, 0.51);
  const wheel = (cx) => inCircle(cx, 0.64, 0.055) && !inCircle(cx, 0.64, 0.022);
  return ((trailer || cab) && !windowCutout) || wheel(0.32) || wheel(0.48) || wheel(0.7);
}

function png(size) {
  const row = size * 4 + 1;
  const raw = Buffer.alloc(row * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * row] = 0; // filter: none
    for (let x = 0; x < size; x += 1) {
      const colour = isTruck((x + 0.5) / size, (y + 0.5) / size) ? FOREGROUND : BACKGROUND;
      raw.set(colour, y * row + 1 + x * 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const size of [192, 512]) {
  const file = join(OUT_DIR, `icon-${size}.png`);
  writeFileSync(file, png(size));
  console.log(`wrote ${file}`);
}
