/**
 * Draws the app mark and writes it out at the sizes a manifest asks for.
 *
 * It rasterises by hand rather than pulling in an image library: the mark is
 * five shapes, and the alternative was a native dependency in the install of an
 * app whose whole claim is that it needs almost nothing.
 */
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { zlibSync } from "fflate";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const INK = [0x0b, 0x0f, 0x0e];
const SHEET = [0xff, 0xff, 0xff];
const LAMP = [0x35, 0xe0, 0x8f];

/** The same geometry as src/app/icon.svg, in its 32-unit space. */
const SHAPES = [
  { kind: "round", x: 0, y: 0, w: 32, h: 32, r: 7, color: INK },
  { kind: "round", x: 5, y: 7, w: 22, h: 18, r: 2.5, color: SHEET },
  { kind: "circle", cx: 11, cy: 13, r: 2.2, color: INK },
  {
    kind: "poly",
    color: INK,
    points: [
      [5, 25],
      [5, 23.4],
      [12.4, 16.4],
      [17.4, 20.8],
      [20.4, 18],
      [27, 23.4],
      [27, 25],
    ],
  },
  { kind: "circle", cx: 24.5, cy: 24.5, r: 5.6, color: INK },
  { kind: "circle", cx: 24.5, cy: 24.5, r: 4, color: LAMP },
];

function insideRound(shape, x, y) {
  const { x: left, y: top, w, h, r } = shape;
  const right = left + w;
  const bottom = top + h;
  if (x < left || x > right || y < top || y > bottom) return false;
  const cx = Math.min(Math.max(x, left + r), right - r);
  const cy = Math.min(Math.max(y, top + r), bottom - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function insideCircle(shape, x, y) {
  return (x - shape.cx) ** 2 + (y - shape.cy) ** 2 <= shape.r ** 2;
}

function insidePoly(shape, x, y) {
  let inside = false;
  const points = shape.points;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function inside(shape, x, y) {
  if (shape.kind === "round") return insideRound(shape, x, y);
  if (shape.kind === "circle") return insideCircle(shape, x, y);
  return insidePoly(shape, x, y);
}

/** 4×4 per pixel: enough to keep the corner radius from looking bitten. */
const SUB = 4;

function draw(size) {
  const pixels = new Uint8Array(size * size * 4);
  const unit = 32 / size;

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < SUB; sy += 1) {
        for (let sx = 0; sx < SUB; sx += 1) {
          const x = (px + (sx + 0.5) / SUB) * unit;
          const y = (py + (sy + 0.5) / SUB) * unit;

          let hit = null;
          for (const shape of SHAPES) if (inside(shape, x, y)) hit = shape.color;
          if (!hit) continue;

          r += hit[0];
          g += hit[1];
          b += hit[2];
          a += 255;
        }
      }

      const samples = SUB * SUB;
      const at = (py * size + px) * 4;
      const covered = a / 255;
      // Straight (non-premultiplied) alpha: the colour is the average of the
      // samples that landed on something, not of all of them.
      pixels[at] = covered ? Math.round(r / covered) : 0;
      pixels[at + 1] = covered ? Math.round(g / covered) : 0;
      pixels[at + 2] = covered ? Math.round(b / covered) : 0;
      pixels[at + 3] = Math.round(a / samples);
    }
  }
  return pixels;
}

/** PNG's own CRC-32, which fflate keeps to itself. */
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const out = new Uint8Array(12 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}

function png(pixels, size) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  header[8] = 8; // bit depth
  header[9] = 6; // truecolour with alpha
  // compression, filter and interlace methods: the only ones PNG defines.

  const stride = size * 4;
  const raw = new Uint8Array((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    raw.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }

  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlibSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ];

  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const file = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}

const targets = [
  [join(root, "public", "icon-192.png"), 192],
  [join(root, "public", "icon-512.png"), 512],
  [join(root, "src", "app", "apple-icon.png"), 180],
];

for (const [path, size] of targets) {
  await writeFile(path, png(draw(size), size));
  console.log(`Wrote ${path.replace(`${root}/`, "")} at ${size}px`);
}
