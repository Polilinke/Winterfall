import { hash01 } from "../math";
import type { Frost } from "../frost";
import type { Drip } from "../streaks";
import type { LightPalette, Surface } from "../types";
import type { Sprites } from "./sprites";

export function drawFrost(ctx: CanvasRenderingContext2D, f: Frost, ox: number, oy: number): void {
  if (f.average() < 0.01) return;
  const p = { x: 0, y: 0, nx: 0, ny: 0 };
  ctx.fillStyle = "rgba(214,234,250,0.10)";
  const ticks: number[] = [];
  for (let i = 0; i < f.count; i++) {
    const lv = f.level[i];
    if (lv < 0.04) continue;
    f.point(i, p);
    const len = lv * (7 + 15 * f.noise(i));
    const bx = ox + p.x;
    const by = oy + p.y;
    ctx.globalAlpha = Math.min(1, lv * 1.2);
    if (p.ny !== 0) ctx.fillRect(bx - 3.5, p.ny > 0 ? by : by - len * 0.6, 7, len * 0.6);
    else ctx.fillRect(p.nx > 0 ? bx : bx - len * 0.6, by - 3.5, len * 0.6, 7);
    const jx = (f.noise(i + 500) - 0.5) * 7;
    ticks.push(bx, by, bx + p.nx * len + jx * Math.abs(p.ny), by + p.ny * len + jx * Math.abs(p.nx));
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(232,245,255,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < ticks.length; i += 4) {
    ctx.moveTo(ticks[i], ticks[i + 1]);
    ctx.lineTo(ticks[i + 2], ticks[i + 3]);
  }
  ctx.stroke();
}

export function drawStreaks(ctx: CanvasRenderingContext2D, drips: Drip[], ox: number, oy: number): void {
  if (!drips.length) return;
  ctx.strokeStyle = "rgba(205,226,246,0.3)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const d of drips) {
    ctx.moveTo(ox + d.x, oy + d.y - d.trail);
    ctx.lineTo(ox + d.x, oy + d.y);
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(225,240,255,0.5)";
  ctx.beginPath();
  for (const d of drips) {
    ctx.moveTo(ox + d.x + 1.7, oy + d.y);
    ctx.arc(ox + d.x, oy + d.y, 1.7, 0, Math.PI * 2);
  }
  ctx.fill();
}

const LIGHT_COLOURS: Record<LightPalette, string[]> = {
  warm: ["255,214,140", "255,190,110", "255,228,170"],
  cool: ["170,214,255", "205,230,255", "140,190,245"],
  multi: ["255,120,110", "255,214,120", "130,220,150", "130,185,255", "230,150,255"],
};

/** Fairy lights strung along the visible parts of a surface's edge. */
export function drawFairyLights(
  ctx: CanvasRenderingContext2D,
  s: Surface,
  sprites: Sprites,
  palette: LightPalette,
  brightness: number,
  time: number,
): void {
  const cols = LIGHT_COLOURS[palette];
  const anchorGap = 84;
  ctx.lineWidth = 1;
  for (let v = 0; v < s.vis.length; v += 2) {
    const a = s.vis[v] + 6;
    const b = s.vis[v + 1] - 6;
    if (b - a < 30) continue;
    const n = Math.max(1, Math.round((b - a) / anchorGap));
    const gap = (b - a) / n;
    ctx.strokeStyle = "rgba(24,32,40,0.55)";
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const x0 = a + k * gap;
      ctx.moveTo(x0, s.y + 2);
      ctx.quadraticCurveTo(x0 + gap / 2, s.y + 16, x0 + gap, s.y + 2);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < n; k++) {
      const x0 = a + k * gap;
      const bulbs = Math.max(2, Math.round(gap / 22));
      for (let j = 1; j < bulbs; j++) {
        const t = j / bulbs;
        const x = x0 + gap * t;
        const y = s.y + 2 + 14 * 2 * t * (1 - t) * 0.5 * 2 * 0.5 + 0.0;
        const seed = hash01(x * 0.13 + s.id);
        const col = cols[Math.floor(seed * cols.length)];
        const flicker = 0.7 + 0.3 * Math.sin(time * (1.4 + seed * 2.2) + seed * 40);
        ctx.globalAlpha = Math.min(1, brightness * flicker);
        const size = 13 + 4 * brightness;
        ctx.drawImage(sprites.glow(col), x - size / 2, y + 2 - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
}
