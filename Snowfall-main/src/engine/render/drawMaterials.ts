import type { Layer, Ripple } from "../accumulation";
import { hash01 } from "../math";

const MIN_H = 0.35;

/** Runs of consecutive columns that are tall enough to draw. */
function runs(l: Layer): [number, number][] {
  const out: [number, number][] = [];
  const h = l.fh.h;
  let start = -1;
  for (let i = 0; i < h.length; i++) {
    if (h[i] > MIN_H) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      out.push([start, i - 1]);
      start = -1;
    }
  }
  if (start >= 0) out.push([start, h.length - 1]);
  return out;
}

function profile(ctx: CanvasRenderingContext2D, l: Layer, a: number, b: number, bump: number): void {
  const { fh, sx, sy } = l;
  const cell = fh.cell;
  ctx.moveTo(sx + a * cell, sy + 1);
  let px = sx + a * cell;
  let py = sy - fh.h[a] * 0.5;
  ctx.lineTo(px, py);
  for (let i = a; i <= b; i++) {
    const nx = sx + (i + 0.5) * cell;
    const ny = sy - fh.h[i] - hash01(i * 0.73 + fh.seed) * bump * Math.min(1, fh.h[i] / 3);
    ctx.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2);
    px = nx;
    py = ny;
  }
  ctx.quadraticCurveTo(px, py, sx + (b + 1) * cell, sy - fh.h[b] * 0.5);
  ctx.lineTo(sx + (b + 1) * cell, sy + 1);
  ctx.closePath();
}

export function drawSnow(ctx: CanvasRenderingContext2D, l: Layer, opacity: number, rgb: [number, number, number]): void {
  const r = runs(l);
  if (!r.length) return;
  const top = l.sy - Math.max(2, l.fh.max()) - 2;
  const g = ctx.createLinearGradient(0, top, 0, l.sy + 1);
  const tint = (v: number, t: number) => Math.round(v + (255 - v) * t);
  g.addColorStop(0, `rgba(${tint(rgb[0], 0.7)},${tint(rgb[1], 0.7)},${tint(rgb[2], 0.7)},${0.97 * opacity})`);
  g.addColorStop(1, `rgba(${Math.round(rgb[0] * 0.86)},${Math.round(rgb[1] * 0.9)},${Math.round(rgb[2] * 0.97)},${0.9 * opacity})`);
  ctx.fillStyle = g;
  ctx.beginPath();
  for (const [a, b] of r) profile(ctx, l, a, b, 0.9);
  ctx.fill();
  // Soft highlight along the crest.
  ctx.strokeStyle = `rgba(255,255,255,${0.55 * opacity})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [a, b] of r) {
    const { fh, sx, sy } = l;
    ctx.moveTo(sx + (a + 0.5) * fh.cell, sy - fh.h[a]);
    for (let i = a + 1; i <= b; i++) ctx.lineTo(sx + (i + 0.5) * fh.cell, sy - fh.h[i] - 0.4);
  }
  ctx.stroke();
}

export function drawWater(ctx: CanvasRenderingContext2D, l: Layer, ripples: Ripple[] | undefined, time: number): void {
  const r = runs(l);
  if (!r.length) return;
  const { fh, sx, sy } = l;
  const g = ctx.createLinearGradient(0, sy - Math.max(2, fh.max()), 0, sy + 1);
  g.addColorStop(0, "rgba(168,206,240,0.5)");
  g.addColorStop(1, "rgba(84,132,190,0.42)");
  ctx.fillStyle = g;
  ctx.beginPath();
  for (const [a, b] of r) profile(ctx, l, a, b, 0);
  ctx.fill();
  // Reflective glints.
  ctx.strokeStyle = "rgba(235,246,255,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [a, b] of r) {
    for (let i = a; i <= b; i += 9) {
      const shimmer = 0.5 + 0.5 * Math.sin(time * 1.7 + i * 0.9 + fh.seed);
      if (shimmer < 0.45) continue;
      const x = sx + (i + 0.5) * fh.cell;
      const y = sy - fh.h[i];
      ctx.moveTo(x, y + 0.5);
      ctx.lineTo(x + 8 + shimmer * 6, y + 0.5);
    }
  }
  ctx.stroke();
  if (ripples) {
    ctx.lineWidth = 1;
    for (const rp of ripples) {
      const t = rp.age / rp.life;
      const lx = rp.x;
      const y = sy - fh.heightAt(lx);
      ctx.strokeStyle = `rgba(225,240,255,${(1 - t) * 0.6})`;
      ctx.beginPath();
      const rad = rp.maxR * t;
      ctx.ellipse(sx + lx, y, rad, rad * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

const LEAF_COLOURS = ["#c4572b", "#d98b2b", "#a63c24", "#e0b341", "#7d5a2b"];

export function drawLeafLitter(ctx: CanvasRenderingContext2D, l: Layer): void {
  const r = runs(l);
  if (!r.length) return;
  const { fh, sx, sy } = l;
  ctx.fillStyle = "rgba(88,52,26,0.92)";
  ctx.beginPath();
  for (const [a, b] of r) profile(ctx, l, a, b, 1.5);
  ctx.fill();
  const buckets: number[][] = LEAF_COLOURS.map(() => []);
  for (const [a, b] of r) {
    for (let i = a; i <= b; i += 2) {
      const n = Math.min(3, Math.ceil(fh.h[i] / 3.5));
      for (let k = 0; k < n; k++) {
        const s = hash01(i * 3.1 + k * 7.7 + fh.seed);
        const s2 = hash01(i * 1.7 + k * 2.3 + fh.seed * 2);
        const x = sx + (i + 0.5) * fh.cell + (s - 0.5) * fh.cell * 2.4;
        const y = sy - fh.h[i] * (0.25 + 0.75 * ((k + 0.5) / n)) + 1;
        buckets[Math.floor(s2 * LEAF_COLOURS.length)].push(x, y, 3.2 + s * 3, s2 * Math.PI);
      }
    }
  }
  buckets.forEach((pts, ci) => {
    if (!pts.length) return;
    ctx.fillStyle = LEAF_COLOURS[ci];
    ctx.beginPath();
    for (let j = 0; j < pts.length; j += 4) {
      ctx.moveTo(pts[j] + pts[j + 2], pts[j + 1]);
      ctx.ellipse(pts[j], pts[j + 1], pts[j + 2], pts[j + 2] * 0.5, pts[j + 3], 0, Math.PI * 2);
    }
    ctx.fill();
  });
}
