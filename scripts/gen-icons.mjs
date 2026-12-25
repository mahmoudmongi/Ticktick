import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const png = (size, rgba) => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const A = [45, 80, 230];
const B = [106, 59, 255];

const segDist = (px, py, x1, y1, x2, y2) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x1 + t * dx - px, y1 + t * dy - py);
};

const render = (size, { radius, inset, check }) => {
  const buf = Buffer.alloc(size * size * 4);
  const ss = 3;
  const total = ss * ss;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bgHits = 0;
      let whiteHits = 0;
      let rSum = 0, gSum = 0, bSum = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px = x + (sx + 0.5) / ss;
          const py = y + (sy + 0.5) / ss;
          const min = inset * size;
          const max = size - min;
          const rr = radius * size;
          const ccx = Math.min(Math.max(px, min + rr), max - rr);
          const ccy = Math.min(Math.max(py, min + rr), max - rr);
          const inside = px >= min && px <= max && py >= min && py <= max && Math.hypot(px - ccx, py - ccy) <= rr;
          if (!inside) continue;
          bgHits++;
          const t = (px + py) / (2 * size);
          const c = mix(A, B, Math.min(1, Math.max(0, t)));
          rSum += c[0]; gSum += c[1]; bSum += c[2];
          const d = Math.min(
            segDist(px, py, check[0] * size, check[1] * size, check[2] * size, check[3] * size),
            segDist(px, py, check[2] * size, check[3] * size, check[4] * size, check[5] * size),
          );
          if (d <= size * 0.052) whiteHits++;
        }
      }
      const i = (y * size + x) * 4;
      if (bgHits === 0) { buf[i + 3] = 0; continue; }
      const fg = whiteHits / total;
      const c = mix([rSum / bgHits, gSum / bgHits, bSum / bgHits], [255, 255, 255], Math.min(1, fg * 1.2));
      buf[i] = Math.round(c[0]);
      buf[i + 1] = Math.round(c[1]);
      buf[i + 2] = Math.round(c[2]);
      buf[i + 3] = Math.round((bgHits / total) * 255);
    }
  }
  return png(size, buf);
};

const out = (name, data) => {
  const file = resolve('public/icons', name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log('wrote', file, data.length, 'bytes');
};

const check = [0.29, 0.53, 0.45, 0.69, 0.73, 0.34];
out('icon-192.png', render(192, { radius: 0.24, inset: 0, check }));
out('icon-512.png', render(512, { radius: 0.24, inset: 0, check }));
out('maskable-512.png', render(512, { radius: 0.5, inset: 0.1, check }));
out('apple-touch-icon.png', render(180, { radius: 0.22, inset: 0, check }));
