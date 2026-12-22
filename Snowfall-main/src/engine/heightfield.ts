import { clamp, hash01 } from "./math";

export interface ReleasedChunk {
  /** Local x of the chunk centre. */
  x: number;
  /** Removed volume in px^2. */
  vol: number;
  /** Average height the chunk was removed from. */
  top: number;
}

export interface DepositOptions {
  spread?: number;
  ignoreCap?: boolean;
}

/**
 * One-dimensional column heightfield describing material (snow, water, leaves) resting on a surface.
 * Volume is conserved by the relaxation step; material only leaves through melting, spilling over an
 * edge or being released/cleared explicitly.
 */
export class Heightfield {
  n = 0;
  width = 0;
  h = new Float32Array(0);
  cap = new Float32Array(0);
  private maxDepth = 14;

  constructor(
    width: number,
    readonly cell: number,
    readonly seed: number,
    /** Maximum height difference between neighbouring columns, in units of `cell` (tan of repose angle). */
    readonly slope: number,
    /** 0 = granular (snow/leaves), >0 = liquid levelling rate. */
    readonly flow = 0,
  ) {
    this.resize(width, true);
  }

  resize(width: number, force = false): void {
    if (!force && Math.abs(width - this.width) < 0.5) return;
    const n = Math.max(4, Math.ceil(width / this.cell));
    const nh = new Float32Array(n);
    if (this.n > 0) {
      for (let i = 0; i < n; i++) {
        const f = ((i + 0.5) / n) * this.n - 0.5;
        const a = clamp(Math.floor(f), 0, this.n - 1);
        const b = Math.min(this.n - 1, a + 1);
        const t = clamp(f - a, 0, 1);
        nh[i] = this.h[a] * (1 - t) + this.h[b] * t;
      }
    }
    this.h = nh;
    this.n = n;
    this.width = width;
    this.cap = new Float32Array(n);
    this.applyDepth(this.maxDepth);
  }

  /** Irregular per-column capacity so different sections gather different amounts and ridges look natural. */
  setMaxDepth(depth: number): void {
    if (Math.abs(depth - this.maxDepth) < 0.01) return;
    this.applyDepth(depth);
  }

  private applyDepth(depth: number): void {
    this.maxDepth = depth;
    const n = this.n;
    for (let i = 0; i < n; i++) {
      // Two octaves of value noise.
      const a = hash01(this.seed * 7.13 + Math.floor(i / 9)) * 0.5 + hash01(this.seed * 3.7 + Math.floor(i / 3)) * 0.5;
      const edge = Math.min(1, (Math.min(i, n - 1 - i) + 1) / 6);
      this.cap[i] = depth * (0.55 + 0.65 * a) * (0.25 + 0.75 * edge);
    }
  }

  heightAt(x: number): number {
    const f = x / this.cell - 0.5;
    const i = Math.floor(f);
    const t = f - i;
    const a = this.h[clamp(i, 0, this.n - 1)];
    const b = this.h[clamp(i + 1, 0, this.n - 1)];
    return a * (1 - t) + b * t;
  }

  total(): number {
    let s = 0;
    for (let i = 0; i < this.n; i++) s += this.h[i];
    return s * this.cell;
  }

  max(): number {
    let m = 0;
    for (let i = 0; i < this.n; i++) if (this.h[i] > m) m = this.h[i];
    return m;
  }

  /** Add `vol` (px^2) around local x. Returns the volume actually stored. */
  deposit(x: number, vol: number, opts: DepositOptions = {}): number {
    const r = opts.spread ?? 1;
    const c = clamp(Math.floor(x / this.cell), 0, this.n - 1);
    let wsum = 0;
    for (let k = -r; k <= r; k++) wsum += r + 1 - Math.abs(k);
    let stored = 0;
    let spill = 0;
    for (let k = -r; k <= r; k++) {
      const j = c + k;
      if (j < 0 || j >= this.n) continue;
      const add = (vol * (r + 1 - Math.abs(k))) / wsum / this.cell;
      if (opts.ignoreCap) {
        this.h[j] += add;
        stored += add;
      } else {
        const room = Math.max(0, this.cap[j] - this.h[j]);
        const put = Math.min(add, room);
        this.h[j] += put;
        stored += put;
        spill += add - put;
      }
    }
    // Spill into nearby columns that still have room, otherwise the surplus is lost off the pile.
    if (spill > 0) {
      for (let d = 1; d <= 4 && spill > 0; d++) {
        for (const j of [c - r - d, c + r + d]) {
          if (j < 0 || j >= this.n) continue;
          const room = Math.max(0, this.cap[j] - this.h[j]);
          const put = Math.min(spill / 2 + 0.0001, room, spill);
          this.h[j] += put;
          stored += put;
          spill -= put;
        }
      }
    }
    return stored * this.cell;
  }

  /** Angle-of-repose relaxation (granular) or levelling (liquid). Conserves volume. */
  relax(dt: number): void {
    const n = this.n;
    const h = this.h;
    if (this.flow > 0) {
      const k = Math.min(0.45, this.flow * dt);
      for (let i = 0; i < n - 1; i++) {
        const flux = (h[i] - h[i + 1]) * k;
        h[i] -= flux;
        h[i + 1] += flux;
      }
      return;
    }
    const lim = this.slope * this.cell;
    const rate = Math.min(1, dt * 10);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n - 1; i++) {
        const d = h[i] - h[i + 1];
        const ad = Math.abs(d);
        if (ad > lim) {
          const m = (ad - lim) * 0.5 * rate;
          if (d > 0) { h[i] -= m; h[i + 1] += m; } else { h[i] += m; h[i + 1] -= m; }
        }
      }
    }
    // Material beyond the ends tumbles over the edge.
    const edgeLim = lim * 1.3;
    if (h[0] > edgeLim) h[0] -= (h[0] - edgeLim) * rate;
    if (h[n - 1] > edgeLim) h[n - 1] -= (h[n - 1] - edgeLim) * rate;
  }

  /** Reduce every column by `rate * dt`, optionally boosted by a position-dependent warmth factor. */
  melt(dt: number, rate: number, warmth?: (localX: number) => number): void {
    for (let i = 0; i < this.n; i++) {
      const boost = warmth ? warmth((i + 0.5) * this.cell) : 0;
      const dh = rate * (1 + boost * 6) * dt;
      this.h[i] = this.h[i] > dh ? this.h[i] - dh : 0;
    }
  }

  /** Remove a fraction of the material, grouped into chunks of `group` columns. */
  takeFraction(frac: number, rand: () => number, group = 6): ReleasedChunk[] {
    const out: ReleasedChunk[] = [];
    for (let g = 0; g < this.n; g += group) {
      let vol = 0;
      let top = 0;
      let cols = 0;
      for (let i = g; i < Math.min(this.n, g + group); i++) {
        const take = this.h[i] * frac * (0.7 + 0.6 * rand());
        if (take <= 0) continue;
        const t = Math.min(take, this.h[i]);
        this.h[i] -= t;
        vol += t * this.cell;
        top += this.h[i] + t;
        cols++;
      }
      if (vol > 0.6 && cols > 0) {
        out.push({ x: (g + Math.min(group, this.n - g) / 2) * this.cell, vol, top: top / cols });
      }
    }
    return out;
  }

  /** Remove everything between two local x positions; returns the removed volume. */
  clearRange(x0: number, x1: number): number {
    const a = clamp(Math.floor(Math.min(x0, x1) / this.cell), 0, this.n - 1);
    const b = clamp(Math.floor(Math.max(x0, x1) / this.cell), 0, this.n - 1);
    let vol = 0;
    for (let i = a; i <= b; i++) {
      vol += this.h[i] * this.cell;
      this.h[i] = 0;
    }
    return vol;
  }

  isEmpty(eps = 0.05): boolean {
    for (let i = 0; i < this.n; i++) if (this.h[i] > eps) return false;
    return true;
  }
}
