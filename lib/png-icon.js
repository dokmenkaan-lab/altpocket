import zlib from 'node:zlib';

// Compact 5x7 uppercase glyph bitmaps for crisp standalone PNG app icons (no native deps).
const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '*': ['00100', '01110', '11111', '01110', '00100', '00100', '00000'],
};

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function parseHexColor(hex) {
  const clean = String(hex || '#008084').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [0, 128, 132];
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Renders a crisp standalone PNG app icon with diagonal gradient, subtle gloss highlight,
 * and centered 1-2 character monogram. Ideal for iOS apple-touch-icon and .mobileconfig WebClips.
 */
export function renderAppIconPng({ letter = 'A', bg = '#008084', size = 180 } = {}) {
  const dim = Math.max(64, Math.min(512, Number(size) || 180));
  const [r0, g0, b0] = parseHexColor(bg);

  // Build top-left lighter stop and bottom-right richer stop
  const rTop = clampByte(r0 + 38);
  const gTop = clampByte(g0 + 38);
  const bTop = clampByte(b0 + 42);
  const rBot = clampByte(r0 * 0.62);
  const gBot = clampByte(g0 * 0.62);
  const bBot = clampByte(b0 * 0.72);

  const normalized = String(letter || 'A')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 2) || 'A';

  const chars = normalized.split('').map((ch) => GLYPHS[ch] || GLYPHS['*']);
  const stride = dim * 4 + 1;
  const raw = Buffer.alloc(stride * dim);

  const glyphCount = chars.length;
  const cell = Math.max(4, Math.floor(dim * (glyphCount === 1 ? 0.088 : 0.062)));
  const gap = glyphCount === 2 ? Math.floor(cell * 1.1) : 0;
  const totalW = glyphCount * (5 * cell) + gap;
  const totalH = 7 * cell;
  const startX = Math.floor((dim - totalW) / 2);
  const startY = Math.floor((dim - totalH) / 2);

  for (let y = 0; y < dim; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // filter type 0 (None)
    const fy = y / (dim - 1);

    for (let x = 0; x < dim; x++) {
      const fx = x / (dim - 1);
      const t = (fx * 0.45 + fy * 0.55);

      // Subtle radial glow near top-center for iOS icon depth
      const dx = fx - 0.5;
      const dy = fy - 0.18;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const glow = Math.max(0, 1 - dist * 1.7) * 28;

      let r = clampByte(rTop + (rBot - rTop) * t + glow);
      let g = clampByte(gTop + (gBot - gTop) * t + glow);
      let b = clampByte(bTop + (bBot - bTop) * t + glow);

      // Subtle diamond ring emblem behind letter
      const cx = fx - 0.5;
      const cy = fy - 0.5;
      const dDiamond = Math.abs(cx) + Math.abs(cy);
      if (dDiamond > 0.37 && dDiamond < 0.395) {
        r = clampByte(r + 22);
        g = clampByte(g + 22);
        b = clampByte(b + 22);
      }

      // Draw crisp monogram pixels + subtle drop shadow
      let hit = false;
      let shadow = false;
      for (let gi = 0; gi < glyphCount; gi++) {
        const gx0 = startX + gi * (5 * cell + gap);
        const relX = x - gx0;
        const relY = y - startY;
        if (relX >= 0 && relX < 5 * cell && relY >= 0 && relY < 7 * cell) {
          const col = Math.floor(relX / cell);
          const row = Math.floor(relY / cell);
          if (chars[gi][row][col] === '1') {
            hit = true;
            break;
          }
        }
        const shX = x - gx0;
        const shY = y - (startY + Math.max(2, Math.floor(cell * 0.35)));
        if (shX >= 0 && shX < 5 * cell && shY >= 0 && shY < 7 * cell) {
          const col = Math.floor(shX / cell);
          const row = Math.floor(shY / cell);
          if (chars[gi][row][col] === '1') {
            shadow = true;
          }
        }
      }

      if (hit) {
        r = 255;
        g = 255;
        b = 255;
      } else if (shadow) {
        r = clampByte(r * 0.65);
        g = clampByte(g * 0.65);
        b = clampByte(b * 0.65);
      }

      const px = rowOff + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(dim, 0);
  ihdr.writeUInt32BE(dim, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw, { level: 6 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}
