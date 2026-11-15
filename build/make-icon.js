'use strict';
// Draws the program icon (a blue disc with a white pen) and writes build/icon.png and build/icon.ico.
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

function draw(n) {
  const px = Buffer.alloc(n * n * 4);
  const SS = 3; // supersampling for smooth edges
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = ((x + (sx + 0.5) / SS) / n) * 32, v = ((y + (sy + 0.5) / SS) / n) * 32; // the 32 px design
          if (Math.hypot(u - 16, v - 16) > 15.4) continue;
          const pen = Math.abs(u + v - 32) < 2.8 && u > 8 && u < 24;
          const tip = Math.hypot(u - 8.6, v - 23.2) < 1.9;
          if (pen || tip) { r += 255; g += 255; b += 255; } else { r += 10; g += 132; b += 255; }
          a += 255;
        }
      }
      const c = SS * SS, i = (y * n + x) * 4;
      const cover = a / (255 * c);
      px[i] = cover ? Math.round(r / (cover * c)) : 0; px[i + 1] = cover ? Math.round(g / (cover * c)) : 0; px[i + 2] = cover ? Math.round(b / (cover * c)) : 0; px[i + 3] = Math.round(a / c);
    }
  }
  return px;
}

const crcTable = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (buf) => { let c = -1; for (const x of buf) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(n) {
  const px = draw(n), raw = Buffer.alloc((n * 4 + 1) * n);
  for (let y = 0; y < n; y++) { raw[y * (n * 4 + 1)] = 0; px.copy(raw, y * (n * 4 + 1) + 1, y * n * 4, (y + 1) * n * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map(png);
const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const dir = Buffer.concat(sizes.map((n, i) => {
  const e = Buffer.alloc(16);
  e[0] = n === 256 ? 0 : n; e[1] = n === 256 ? 0 : n; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(images[i].length, 8); e.writeUInt32LE(offset, 12);
  offset += images[i].length;
  return e;
}));
fs.writeFileSync(path.join(__dirname, 'icon.ico'), Buffer.concat([head, dir, ...images]));
fs.writeFileSync(path.join(__dirname, 'icon.png'), images[images.length - 1]);
console.log('icon written');
