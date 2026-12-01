import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const buildDir = path.join(rootDir, 'build');
fs.mkdirSync(buildDir, { recursive: true });

// Precompute CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sdRoundedRect(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const len = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  return len + Math.min(Math.max(qx, qy), 0) - r;
}

function sdCapsule(px, py, ax, ay, bx, by, r) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

function renderIconRGBA(size) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size; // 0..1
      const v = (y + 0.5) / size; // 0..1
      const px = (u - 0.5) * 2; // -1..1
      const py = (v - 0.5) * 2; // -1..1

      // Squircle / rounded icon mask
      const dBox = sdRoundedRect(px, py, 0.88, 0.88, 0.38);
      const aa = 1 - smoothstep(-0.015, 0.015, dBox);

      if (aa <= 0.001) {
        continue;
      }

      // Apple Music Sing style gradient: deep indigo -> vibrant magenta -> warm coral + cyan glow
      const t1 = Math.max(0, Math.min(1, u * 0.75 + v * 0.45));
      let r = 92 * (1 - t1) + 250 * t1;
      let g = 45 * (1 - t1) + 52 * t1;
      let b = 225 * (1 - t1) + 122 * t1;

      // Cyan / violet orb top-right
      const dOrb1 = Math.hypot(px - 0.42, py + 0.42);
      const orb1 = Math.exp(-dOrb1 * dOrb1 * 3.2);
      r = r * (1 - orb1 * 0.45) + 56 * (orb1 * 0.45);
      g = g * (1 - orb1 * 0.45) + 189 * (orb1 * 0.45);
      b = b * (1 - orb1 * 0.45) + 248 * (orb1 * 0.45);

      // Soft magenta glow bottom-left
      const dOrb2 = Math.hypot(px + 0.35, py - 0.38);
      const orb2 = Math.exp(-dOrb2 * dOrb2 * 2.5);
      r = r * (1 - orb2 * 0.35) + 244 * (orb2 * 0.35);
      g = g * (1 - orb2 * 0.35) + 63 * (orb2 * 0.35);
      b = b * (1 - orb2 * 0.35) + 148 * (orb2 * 0.35);

      // Subtle inner specular border
      const borderGlow = Math.exp(-Math.pow((dBox + 0.02) * 26, 2)) * 0.25;
      r += 255 * borderGlow;
      g += 255 * borderGlow;
      b += 255 * borderGlow;

      // Minimalist microphone + sound waves glyph in center
      // Mic capsule head
      const dMicHead = sdCapsule(px, py, 0, -0.34, 0, -0.02, 0.16);
      // Mic stand arc (lower U)
      const dArcCircle = Math.abs(Math.hypot(px, py - 0.02) - 0.27) - 0.032;
      const dArc = py >= -0.02 ? dArcCircle : 1.0;
      // Mic stem & base
      const dStem = sdCapsule(px, py, 0, 0.29, 0, 0.44, 0.032);
      const dBase = sdCapsule(px, py, -0.15, 0.44, 0.15, 0.44, 0.032);
      // Side sound waves
      const dWaveL1 = sdCapsule(px, py, -0.43, -0.22, -0.43, 0.04, 0.028);
      const dWaveR1 = sdCapsule(px, py, 0.43, -0.22, 0.43, 0.04, 0.028);
      const dWaveL2 = sdCapsule(px, py, -0.57, -0.14, -0.57, -0.04, 0.024);
      const dWaveR2 = sdCapsule(px, py, 0.57, -0.14, 0.57, -0.04, 0.024);

      const dGlyph = Math.min(dMicHead, dArc, dStem, dBase, dWaveL1, dWaveR1, dWaveL2, dWaveR2);
      const glyphAlpha = 1 - smoothstep(-0.012, 0.012, dGlyph);

      // Soft shadow behind glyph
      const shadowDist = Math.min(
        sdCapsule(px, py - 0.03, 0, -0.34, 0, -0.02, 0.16),
        sdCapsule(px, py - 0.03, 0, 0.29, 0, 0.44, 0.032)
      );
      const shadowAlpha = (1 - smoothstep(-0.03, 0.08, shadowDist)) * 0.22 * (1 - glyphAlpha);
      r *= 1 - shadowAlpha;
      g *= 1 - shadowAlpha;
      b *= 1 - shadowAlpha;

      // Composite white glyph
      r = r * (1 - glyphAlpha) + 255 * glyphAlpha;
      g = g * (1 - glyphAlpha) + 255 * glyphAlpha;
      b = b * (1 - glyphAlpha) + 255 * glyphAlpha;

      const idx = (y * size + x) * 4;
      rgba[idx] = clamp(r);
      rgba[idx + 1] = clamp(g);
      rgba[idx + 2] = clamp(b);
      rgba[idx + 3] = clamp(aa * 255);
    }
  }
  return rgba;
}

function buildICOFromPNGs(entries) {
  // ICO header: 6 bytes, 16 bytes per entry
  const count = entries.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  let offset = header.length;
  const chunks = [header];
  entries.forEach((entry, i) => {
    const base = 6 + i * 16;
    header[base] = entry.size >= 256 ? 0 : entry.size;
    header[base + 1] = entry.size >= 256 ? 0 : entry.size;
    header[base + 2] = 0;
    header[base + 3] = 0;
    header.writeUInt16LE(1, base + 4); // planes
    header.writeUInt16LE(32, base + 6); // bpp
    header.writeUInt32LE(entry.png.length, base + 8);
    header.writeUInt32LE(offset, base + 12);
    offset += entry.png.length;
    chunks.push(entry.png);
  });

  return Buffer.concat(chunks);
}

const png512 = encodePNG(512, 512, renderIconRGBA(512));
fs.writeFileSync(path.join(buildDir, 'icon.png'), png512);

const icoSizes = [256, 128, 64, 48, 32, 16];
const icoEntries = icoSizes.map((s) => ({
  size: s,
  png: encodePNG(s, s, renderIconRGBA(s)),
}));
const icoBuf = buildICOFromPNGs(icoEntries);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuf);

console.log('[generate-icon] Generados build/icon.png y build/icon.ico');
