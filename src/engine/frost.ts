import { hash01 } from "./math";

const SPACING = 7;

/** Frost along a window's outline. Level 0..1 per sample around the perimeter. */
export class Frost {
  w = 0;
  h = 0;
  level = new Float32Array(0);
  nTop = 0;
  nSide = 0;
  readonly seed: number;

  constructor(w: number, h: number, seed: number) {
    this.seed = seed;
    this.resize(w, h);
  }

  get count(): number {
    return this.level.length;
  }

  resize(w: number, h: number): void {
    if (Math.abs(w - this.w) < 2 && Math.abs(h - this.h) < 2) return;
    const nTop = Math.max(4, Math.round(w / SPACING));
    const nSide = Math.max(4, Math.round(h / SPACING));
    const n = nTop * 2 + nSide * 2;
    if (n !== this.level.length) {
      const old = this.level;
      const next = new Float32Array(n);
      if (old.length) for (let i = 0; i < n; i++) next[i] = old[Math.min(old.length - 1, Math.floor((i / n) * old.length))];
      this.level = next;
    }
    this.nTop = nTop;
    this.nSide = nSide;
    this.w = w;
    this.h = h;
  }

  /** Position of sample i in window-local px plus the inward normal. */
  point(i: number, out: { x: number; y: number; nx: number; ny: number }): void {
    const { nTop, nSide, w, h } = this;
    if (i < nTop) {
      out.x = ((i + 0.5) / nTop) * w; out.y = 0; out.nx = 0; out.ny = 1;
    } else if (i < nTop + nSide) {
      out.x = w; out.y = ((i - nTop + 0.5) / nSide) * h; out.nx = -1; out.ny = 0;
    } else if (i < nTop * 2 + nSide) {
      out.x = w - ((i - nTop - nSide + 0.5) / nTop) * w; out.y = h; out.nx = 0; out.ny = -1;
    } else {
      out.x = 0; out.y = h - ((i - nTop * 2 - nSide + 0.5) / nSide) * h; out.nx = 1; out.ny = 0;
    }
  }

  noise(i: number): number {
    return hash01(this.seed * 13.7 + i * 1.91);
  }

  grow(dt: number, rate: number): void {
    for (let i = 0; i < this.level.length; i++) {
      const v = this.level[i];
      this.level[i] = Math.min(1, v + rate * dt * (1 - v) * (0.4 + 0.9 * this.noise(i)));
    }
  }

  decay(dt: number, rate: number, warmth?: (x: number, y: number) => number, ox = 0, oy = 0): void {
    const p = { x: 0, y: 0, nx: 0, ny: 0 };
    for (let i = 0; i < this.level.length; i++) {
      if (this.level[i] <= 0) continue;
      let r = rate;
      if (warmth) {
        this.point(i, p);
        r += warmth(ox + p.x, oy + p.y) * 0.6;
      }
      this.level[i] = Math.max(0, this.level[i] - r * dt);
    }
  }

  /** Wipe frost within `radius` of a window-local point. */
  scrape(px: number, py: number, radius: number): number {
    const p = { x: 0, y: 0, nx: 0, ny: 0 };
    let cleared = 0;
    for (let i = 0; i < this.level.length; i++) {
      if (this.level[i] <= 0) continue;
      this.point(i, p);
      // The frost extends inward, so measure to a point a few px inside the window.
      const d = Math.hypot(p.x + p.nx * 10 - px, p.y + p.ny * 10 - py);
      if (d < radius) {
        cleared += this.level[i];
        this.level[i] = Math.max(0, this.level[i] - (1 - d / radius) * 0.9 - 0.15);
      }
    }
    return cleared;
  }

  average(): number {
    let s = 0;
    for (let i = 0; i < this.level.length; i++) s += this.level[i];
    return this.level.length ? s / this.level.length : 0;
  }
}
