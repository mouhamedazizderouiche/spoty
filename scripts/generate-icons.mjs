import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcBuf), 0);
  return Buffer.concat([len, t, data, crc]);
}

function generateIcon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.42;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Default dark Spotify background #121212
      let r = 0x12, g = 0x12, b = 0x12, a = 0xff;

      // Green circle #1DB954
      if (dist <= outerR) {
        r = 0x1d; g = 0xb9; b = 0x54;

        // Three curved black sound waves inside the circle
        const nx = dx / outerR;
        const ny = dy / outerR;
        const arcCenterY = 1.65;
        const arcDist = Math.hypot(nx, ny - arcCenterY);
        const angle = Math.atan2(ny - arcCenterY, nx);

        const waves = [
          { r: 1.92, halfW: 0.068, maxAng: 0.34 },
          { r: 1.66, halfW: 0.058, maxAng: 0.30 },
          { r: 1.42, halfW: 0.048, maxAng: 0.25 },
        ];

        for (const w of waves) {
          const angFromTop = Math.abs(angle + Math.PI / 2 - 0.06);
          if (Math.abs(arcDist - w.r) <= w.halfW && angFromTop <= w.maxAng) {
            r = 0x12; g = 0x12; b = 0x12;
          }
        }
      }

      const idx = rowStart + 1 + x * 4;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon-192.png'), generateIcon(192));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), generateIcon(512));
fs.writeFileSync(path.join(outDir, 'icon-1024.png'), generateIcon(1024));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), generateIcon(180));
console.log('Generated PWA & iOS 1024px icons in public/icons');
