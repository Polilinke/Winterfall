import { Heightfield, type DepositOptions, type ReleasedChunk } from "./heightfield";
import { clamp, hash01 } from "./math";
import type { EngineConfig, Material, Surface, SurfaceKind } from "./types";

export interface Ripple {
  x: number;
  age: number;
  life: number;
  maxR: number;
}

export interface Layer {
  id: number;
  material: Material;
  kind: SurfaceKind;
  fh: Heightfield;
  /** Last known surface geometry, kept so material can fall off when a window disappears. */
  sx: number;
  sy: number;
  sw: number;
  vis: number[];
}

const MATERIALS: Material[] = ["snow", "water", "leaves"];

const slopeFor = (m: Material) => (m === "snow" ? 1.15 : m === "leaves" ? 0.75 : 0.1);
const flowFor = (m: Material) => (m === "water" ? 8 : 0);
const depthFor = (m: Material, cfg: EngineConfig) =>
  m === "snow" ? cfg.maxDepth : m === "leaves" ? cfg.maxDepth * 0.8 : Math.max(2, cfg.maxDepth * 0.3);

/** Owns every heightfield (one per surface and material) and everything that changes them over time. */
export class Accumulation {
  layers = new Map<string, Layer>();
  ripples = new Map<number, Ripple[]>();
  private key = (id: number, m: Material) => id + ":" + m;

  get(id: number, m: Material): Layer | undefined {
    return this.layers.get(this.key(id, m));
  }

  heightAt(s: Surface, m: Material, x: number): number {
    const l = this.layers.get(this.key(s.id, m));
    return l ? l.fh.heightAt(x - s.x) : 0;
  }

  private ensure(s: Surface, m: Material, cfg: EngineConfig): Layer {
    const k = this.key(s.id, m);
    let l = this.layers.get(k);
    if (!l) {
      const fh = new Heightfield(s.w, cfg.profile.cell, hash01(s.id * 1.3 + m.length) * 100 + 1, slopeFor(m), flowFor(m));
      fh.setMaxDepth(depthFor(m, cfg));
      l = { id: s.id, material: m, kind: s.kind, fh, sx: s.x, sy: s.y, sw: s.w, vis: s.vis };
      this.layers.set(k, l);
    }
    return l;
  }

  deposit(s: Surface, m: Material, x: number, vol: number, cfg: EngineConfig, opts: DepositOptions = {}): void {
    const l = this.ensure(s, m, cfg);
    l.fh.deposit(x - s.x, vol, opts);
  }

  addRipple(s: Surface, x: number, maxR: number): void {
    let list = this.ripples.get(s.id);
    if (!list) this.ripples.set(s.id, (list = []));
    if (list.length < 24) list.push({ x: x - s.x, age: 0, life: 0.9, maxR });
  }

  /**
   * Per-frame upkeep: geometry follow, relaxation, melting, evaporation, decay of inactive materials.
   * Layers whose surface vanished are returned through `onOrphan` so their snow can fall.
   */
  update(
    surfaces: Surface[],
    cfg: EngineConfig,
    active: Material | null,
    dt: number,
    warmth: (x: number, y: number) => number,
    raining: boolean,
    onOrphan: (l: Layer) => void,
  ): void {
    const byId = new Map<number, Surface>();
    for (const s of surfaces) byId.set(s.id, s);

    for (const [k, l] of this.layers) {
      const s = byId.get(l.id);
      if (!s) {
        if (l.material === "snow" && l.material === active && !l.fh.isEmpty(0.4)) onOrphan(l);
        this.layers.delete(k);
        this.ripples.delete(l.id);
        continue;
      }
      l.sx = s.x; l.sy = s.y; l.sw = s.w; l.vis = s.vis; l.kind = s.kind;
      l.fh.resize(s.w);
      l.fh.setMaxDepth(depthFor(l.material, cfg));
      l.fh.relax(dt);

      if (l.material !== active) {
        // Material that does not belong to the current environment thaws or dries out over a few seconds.
        l.fh.melt(dt, 3, undefined);
        if (l.fh.isEmpty()) this.layers.delete(k);
        continue;
      }
      if (l.material === "snow" && cfg.melting) {
        const sx = s.x;
        l.fh.melt(dt, cfg.meltRate, (lx) => warmth(sx + lx, s.y));
      } else if (l.material === "snow") {
        // Even without melting, a nearby fireplace slowly thaws the snow.
        const sx = s.x;
        l.fh.melt(dt, 0.0, (lx) => {
          const w = warmth(sx + lx, s.y);
          return w > 0 ? w * 0.5 : 0;
        });
      }
      if (l.material === "water") l.fh.melt(dt, cfg.evaporation * (raining ? 0.25 : 1), undefined);
    }

    // A light, deterministic baseline deposit makes stationary window tops visibly collect snow
    // within a few seconds even when individual flakes miss a narrow collision edge. Particle
    // impacts still provide the irregular, heavier deposits on top of this baseline.
    if (active === "snow" && cfg.accumulate && cfg.intensity > 0) {
      const rate = 0.5 * cfg.intensity; // target roughly 1–1.5 px of visible cover in five seconds
      for (const surface of surfaces) {
        const layer = this.ensure(surface, "snow", cfg);
        // Deposit on irregularly varied columns rather than at a fixed 12px interval.
        // Two noise scales create broad drifts with small natural imperfections, avoiding
        // the repeated evenly-spaced wave pattern on long window edges.
        for (let i = 0; i < surface.vis.length; i += 2) {
          const start = Math.max(0, surface.vis[i] - surface.x);
          const end = Math.min(surface.w, surface.vis[i + 1] - surface.x);
          const first = Math.max(0, Math.floor(start / cfg.profile.cell));
          const last = Math.min(layer.fh.n - 1, Math.ceil(end / cfg.profile.cell));
          for (let col = first; col <= last; col++) {
            const broad = hash01(surface.id * 31.7 + Math.floor(col / 7) * 13.1);
            const fine = hash01(surface.id * 97.3 + col * 19.19);
            const amount = 0.22 + broad * 0.58 + fine * 0.38;
            if (fine < 0.12) continue; // scattered thin patches keep the edge from looking machined
            const x = (col + 0.5) * cfg.profile.cell;
            layer.fh.deposit(x, cfg.profile.cell * rate * dt * amount, { spread: 1 });
          }
        }
      }
    }

    for (const [id, list] of this.ripples) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].age += dt;
        if (list[i].age > list[i].life) list.splice(i, 1);
      }
      if (!list.length) this.ripples.delete(id);
    }
  }

  /** Release a fraction of a surface's snow and report the chunks. */
  release(id: number, frac: number, rand: () => number): { layer: Layer; chunks: ReleasedChunk[] } | null {
    const layer = this.get(id, "snow");
    if (!layer) return null;
    const chunks = layer.fh.takeFraction(frac, rand, 6);
    return chunks.length ? { layer, chunks } : null;
  }

  /** Scoop material under a blade, leave a cleared path and heap it up in front. Returns the volume moved. */
  push(surfaces: Surface[], material: Material, x0: number, x1: number, bladeBottom: number, dir: 1 | -1, cfg: EngineConfig): number {
    let moved = 0;
    for (const s of surfaces) {
      const l = this.get(s.id, material);
      if (!l) continue;
      if (Math.abs(bladeBottom - s.y) > 18) continue;
      const a = Math.max(x0, s.x) - s.x;
      const b = Math.min(x1, s.x + s.w) - s.x;
      if (b <= a) continue;
      const vol = l.fh.clearRange(a, b);
      if (vol <= 0) continue;
      moved += vol;
      // Build a compact leading ridge with a short trailing windrow. The previous
      // 210px spread diluted the displaced snow so much that the blade cleared its
      // path but failed to heap snow above the original surface depth.
      // Keep the ridge broad enough to look natural, but concentrate the material
      // close to the blade so a visible pile forms without an excessively tall wall.
      const pushWidth = Math.min(165, Math.max(76, 62 + Math.sqrt(vol) * 1.8));
      const lead = dir > 0 ? b + 8 : a - 8;
      const samples = 12;
      const direction = dir > 0 ? 1 : -1;
      const safeMargin = 6 * l.fh.cell;
      let deposited = 0;
      for (let n = 0; n < samples; n++) {
        const t = (n + 0.5) / samples;
        const rawTarget = lead + direction * t * pushWidth;
        // Keep each spread inside the surface. This avoids silently losing snow
        // when the blade pushes toward a screen/window edge.
        const target = clamp(rawTarget, safeMargin, Math.max(safeMargin, s.w - safeMargin));
        const visible = s.vis.some((edge, i) => i % 2 === 0 && target >= edge - s.x && target <= s.vis[i + 1] - s.x);
        if (visible) {
          const amount = n === samples - 1 ? vol - deposited : vol / samples;
          deposited += l.fh.deposit(target, amount, { spread: 6, ignoreCap: true });
        }
      }
      // If part of the intended windrow is occluded, retain the remaining material
      // at the visible leading edge instead of discarding it.
      if (deposited < vol) {
        const fallback = clamp(lead + direction * 10, safeMargin, Math.max(safeMargin, s.w - safeMargin));
        l.fh.deposit(fallback, vol - deposited, { spread: 6, ignoreCap: true });
      }
    }
    void cfg;
    return moved;
  }

  clear(): void {
    this.layers.clear();
    this.ripples.clear();
  }

  materials(): Material[] {
    return MATERIALS;
  }
}
