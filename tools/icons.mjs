// Original minimalist moving-average trend mark for Weight Trend (MIT · TaiOne).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function mix(a, b, t) {
  const clamped = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * clamped),
    Math.round(a[1] + (b[1] - a[1]) * clamped),
    Math.round(a[2] + (b[2] - a[2]) * clamped)
  ];
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function smoothCurveY(nx) {
  // Gentle downward-trending calm wave representing a 7-day EMA weight curve.
  return 0.34 + 0.30 * nx - 0.045 * Math.sin(nx * Math.PI * 2.15 + 0.3);
}

const bg = [245, 243, 236];      // #f5f3ec warm paper
const card = [52, 87, 71];       // #345747 forest green tile
const lineCol = [245, 243, 236]; // #f5f3ec crisp chalk stroke
const dotDim = [152, 184, 168];  // soft sage raw daily readings
const dotHi = [232, 180, 122];   // warm amber target/latest dot
const guideCol = [94, 128, 111]; // subtle baseline grid

mkdirSync('icons', { recursive: true });

for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  // Pre-sample polyline for the smooth curve in normalized coordinates [0.16..0.84].
  const pts = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = 0.17 + 0.66 * t;
    pts.push([x * n, smoothCurveY(t) * n]);
  }
  // Scattered daily readings around the trend line (above & below, calming noise).
  const rawDots = [
    [0.20, 0.25], [0.30, 0.48], [0.41, 0.33],
    [0.52, 0.56], [0.62, 0.44], [0.73, 0.64]
  ].map(([x, y]) => [x * n, y * n]);
  const endPt = pts[pts.length - 1];
  const strokeHalf = n * 0.032;
  const smallDotR = n * 0.029;
  const endDotR = n * 0.052;
  const cornerR = n * 0.20;
  const inset = n * 0.0; // full-bleed forest tile so iOS/Android mask cleanly

  // Dashed goal line near the bottom
  const goalY = 0.72 * n;
  const aa = Math.max(1, n * 0.006);

  for (let y = 0; y < n; y++) {
    const rowStart = y * (n * 3 + 1);
    data[rowStart] = 0;
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let col = card;

      // Subtle horizontal rounded framing if needed (keep full-bleed for crisp OS masking)
      const qx = Math.abs(px - n / 2) - (n / 2 - inset - cornerR);
      const qy = Math.abs(py - n / 2) - (n / 2 - inset - cornerR);
      const sdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cornerR;
      if (sdf > 0) {
        // Keep corner pixels full-bleed on dark-green tile for maskable safety; no white halo
        col = card;
      }

      // Dashed reference line
      if (px >= n * 0.18 && px <= n * 0.82) {
        const dashPhase = ((px - n * 0.18) / (n * 0.075)) % 1;
        if (dashPhase < 0.55) {
          const gd = Math.abs(py - goalY) - n * 0.011;
          if (gd < aa) {
            const cov = 1 - Math.max(0, gd / aa);
            col = mix(col, guideCol, cov);
          }
        }
      }

      // Subtle raw daily reading dots
      for (const [dx, dy] of rawDots) {
        const d = Math.hypot(px - dx, py - dy) - smallDotR;
        if (d < aa) {
          const cov = 1 - Math.max(0, d / aa);
          col = mix(col, dotDim, cov * 0.9);
        }
      }

      // Main smooth trend curve
      let minSeg = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSegment(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (d < minSeg) minSeg = d;
      }
      const lineDist = minSeg - strokeHalf;
      if (lineDist < aa) {
        const cov = 1 - Math.max(0, lineDist / aa);
        col = mix(col, lineCol, cov);
      }

      // Outer ring on latest trend node
      const endD = Math.hypot(px - endPt[0], py - endPt[1]);
      if (endD < endDotR + n * 0.022 + aa) {
        const ringCov = 1 - Math.max(0, (endD - (endDotR + n * 0.02)) / aa);
        col = mix(col, card, ringCov);
      }
      if (endD < endDotR + aa) {
        const innerCov = 1 - Math.max(0, (endD - endDotR) / aa);
        col = mix(col, dotHi, innerCov);
      }

      // Subtle crisp outer highlight ring for warm-paper feel? No, clean solid looks sharper on home screens.
      const idx = rowStart + 1 + x * 3;
      data[idx] = col[0];
      data[idx + 1] = col[1];
      data[idx + 2] = col[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(`icons/app-${n}.png`, png);
}
void bg;
console.log('Generated Weight Trend icons: 180, 192, 512');
