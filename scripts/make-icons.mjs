// Generates the app icons in public/ with no extra dependencies.
// Run: node scripts/make-icons.mjs
// The icon is a small double-knitting-style motif: a 7 x 7 chart of
// rectangular cells (slightly wider than tall) in two colors.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

const BG = [0x2f, 0x5d, 0x62]; // icon background (deep teal)
const A = [0xf6, 0xf1, 0xe7]; // light yarn
const B = [0xd9, 0x6c, 0x4f]; // contrast yarn

// 1 = contrast color. A diamond motif.
const MOTIF = [
  '0001000',
  '0011100',
  '0111110',
  '1111111',
  '0111110',
  '0011100',
  '0001000',
];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, pixel) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x, y);
      const i = y * (size * 3 + 1) + 1 + x * 3;
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// `fill` = fraction of the icon the chart occupies (smaller for maskable safe zone).
function icon(size, fill) {
  const n = MOTIF.length;
  const chartW = size * fill;
  const cellW = chartW / n;
  const cellH = cellW / 1.2; // knitted cells are wider than tall
  const chartH = cellH * n;
  const x0 = (size - chartW) / 2;
  const y0 = (size - chartH) / 2;
  const gap = Math.max(1, size / 160);
  return png(size, (x, y) => {
    const cx = Math.floor((x - x0) / cellW);
    const cy = Math.floor((y - y0) / cellH);
    if (cx < 0 || cy < 0 || cx >= n || cy >= n) return BG;
    const inX = x - x0 - cx * cellW;
    const inY = y - y0 - cy * cellH;
    if (inX < gap || inY < gap) return BG; // grid gap between cells
    return MOTIF[cy][cx] === '1' ? B : A;
  });
}

writeFileSync(join(out, 'pwa-192.png'), icon(192, 0.72));
writeFileSync(join(out, 'pwa-512.png'), icon(512, 0.72));
writeFileSync(join(out, 'pwa-maskable-512.png'), icon(512, 0.56));
writeFileSync(join(out, 'apple-touch-icon.png'), icon(180, 0.72));
console.log('Icons written to', out);
