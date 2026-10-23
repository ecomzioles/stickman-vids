import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';

export interface Img { w: number; h: number; d: Buffer }
export const readPng = (f: string): Img => { const p = PNG.sync.read(readFileSync(f)); return { w: p.width, h: p.height, d: p.data }; };
export const px = (im: Img, x: number, y: number): [number, number, number] => { const i = (y * im.w + x) * 4; return [im.d[i], im.d[i + 1], im.d[i + 2]]; };

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, mx ? d / mx : 0, mx];
}
export const near = (a: [number, number, number], b: [number, number, number], tol: number) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;
export const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export function count(im: Img, box: { x0: number; y0: number; x1: number; y1: number }, pred: (p: [number, number, number], x: number, y: number) => boolean, step = 2): number {
  let n = 0;
  for (let y = Math.max(0, Math.floor(box.y0)); y < Math.min(im.h, box.y1); y += step) for (let x = Math.max(0, Math.floor(box.x0)); x < Math.min(im.w, box.x1); x += step) if (pred(px(im, x, y), x, y)) n++;
  return n * step * step;
}

/** Caption pixels: bright fill (white or accent) with a near-black stroke pixel within 8 px horizontally. */
export function captionPixels(im: Img, box: { x0: number; y0: number; x1: number; y1: number }, fills: [number, number, number][]): { n: number; minX: number; maxX: number } {
  let n = 0, minX = 1e9, maxX = -1;
  const xs: number[] = [], pts: [number, number][] = [];
  for (let y = Math.max(0, Math.floor(box.y0)); y < Math.min(im.h, box.y1); y += 2) for (let x = Math.max(8, Math.floor(box.x0)); x < Math.min(im.w - 8, box.x1); x += 2) {
    const p = px(im, x, y);
    // tolerate fade-in/out: the pixel may be the fill colour scaled toward black
    if (!fills.some(f => { const k = (p[0] + p[1] + p[2]) / Math.max(1, f[0] + f[1] + f[2]); return k >= 0.45 && k <= 1.08 && near(p, [f[0] * k, f[1] * k, f[2] * k], 24); })) continue;
    let stroke = false;
    for (let k = 3; k <= 8 && !stroke; k++) { const a = px(im, x - k, y), b = px(im, x + k, y); if ((a[0] + a[1] + a[2]) < 60 || (b[0] + b[1] + b[2]) < 60) stroke = true; }
    if (stroke) { n += 4; minX = Math.min(minX, x); maxX = Math.max(maxX, x); xs.push(x); pts.push([x, y]); }
  }
  // drop isolated specks (snow, dust, rain): a caption glyph spans 30+ px vertically, a flake about 14 px
  const span = new Map<number, [number, number]>();
  for (const [x, y] of pts) { const k = x >> 4, v = span.get(k); span.set(k, v ? [Math.min(v[0], y), Math.max(v[1], y)] : [y, y]); }
  const dense = xs.filter(x => { const v = span.get(x >> 4)!; return v[1] - v[0] >= 28; });
  if (dense.length) {
    // captions are centred: keep only the run of columns (gaps under 64 px) nearest the frame centre, so a prop
    // crossing the band elsewhere (an arm, a door edge) does not read as overflow
    const keys = [...new Set(dense.map(x => x >> 4))].sort((p, q) => p - q);
    const runs: number[][] = [];
    for (const k of keys) { const r = runs[runs.length - 1]; if (r && k - r[r.length - 1] <= 4) r.push(k); else runs.push([k]); }
    const mid = (im.w / 2) >> 4;
    const dist = (r: number[]) => (mid < r[0] ? r[0] - mid : mid > r[r.length - 1] ? mid - r[r.length - 1] : 0);
    const best = runs.reduce((a2, r) => (dist(r) < dist(a2) ? r : a2), runs[0]);
    const lo = best[0], hi = best[best.length - 1];
    xs.length = 0; xs.push(...dense.filter(x => (x >> 4) >= lo && (x >> 4) <= hi)); minX = Math.min(...xs); maxX = Math.max(...xs);
  }
  // robust bounds (2nd..98th percentile) so a thin pale prop crossing the band does not read as caption overflow
  if (xs.length > 50) { xs.sort((a, b) => a - b); minX = xs[Math.floor(xs.length * 0.02)]; maxX = xs[Math.floor(xs.length * 0.98)]; }
  return { n, minX, maxX };
}
