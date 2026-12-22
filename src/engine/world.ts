import { Accumulation, type Layer } from "./accumulation";
import { spawnAmbient, prefill, mainKindOf } from "./ambient";
import { envInfo } from "./environments";
import { Frost } from "./frost";
import { clamp, mulberry32 } from "./math";
import { K, ParticleSystem, type Air, type Kind } from "./particles";
import { GlassStreaks } from "./streaks";
import { buildSurfaces, isVisibleAt } from "./surfaces";
import type { EngineConfig, LocalWindow, Material, Surface, TaskbarRect } from "./types";
import { WindowTracker, type TrackedWindow } from "./windowTracker";

export interface HeatSource {
  x: number;
  y: number;
  r: number;
  power: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  trail: number[];
}

export interface FogBank {
  x: number;
  y: number;
  r: number;
  vx: number;
  a: number;
}

/**
 * The simulation. It knows nothing about canvases or React: feed it window samples with `ingest`
 * and advance it with `step`. Rendering reads its public state.
 */
export class World {
  W = 1920;
  H = 1080;
  time = 0;
  cfg!: EngineConfig;
  readonly rand: () => number;
  ps: ParticleSystem;
  tracker = new WindowTracker();
  taskbars: TaskbarRect[] = [];
  surfaces: Surface[] = [];
  acc = new Accumulation();
  frost = new Map<number, Frost>();
  streaks = new GlassStreaks();
  projectiles: Projectile[] = [];
  heat: HeatSource[] = [];
  fog: FogBank[] = [];
  flash = 0;
  spawnCarry = 0;
  active: Material | null = "snow";
  nowMs = 0;
  private nextFlash = 6;
  private env = "";

  constructor(rand: () => number = mulberry32(1337), cap = 4000) {
    this.rand = rand;
    this.ps = new ParticleSystem(cap);
  }

  resize(W: number, H: number): void {
    this.W = W;
    this.H = H;
  }

  setConfig(cfg: EngineConfig): void {
    const first = !this.cfg;
    this.cfg = cfg;
    this.active = envInfo(cfg.environment).material;
    if (first || cfg.environment !== this.env) {
      this.env = cfg.environment;
      const main = mainKindOf(cfg.environment);
      // Drop ambient particles that belong to the old environment; keep clumps/splashes in flight.
      for (let i = this.ps.count - 1; i >= 0; i--) {
        const k = this.ps.kind[i];
        if (k !== K.Clump && k !== K.Splash && k !== K.Ember && k !== main) this.ps.remove(i);
      }
      this.fog = [];
      if (cfg.environment === "mist") {
        for (let i = 0; i < 8; i++) {
          this.fog.push({ x: this.rand() * this.W, y: this.H * (0.3 + this.rand() * 0.6), r: 260 + this.rand() * 320, vx: 6 + this.rand() * 14, a: 0.05 + this.rand() * 0.06 });
        }
      }
      this.spawnCarry = 0;
      prefill(this);
    }
  }

  /** Feed one native sample (already converted into this overlay's CSS-pixel space). */
  ingest(windows: LocalWindow[], taskbars: TaskbarRect[], nowMs: number): void {
    this.taskbars = taskbars;
    this.tracker.ingest(windows, nowMs);
  }

  private warmth = (x: number, y: number): number => {
    let sum = 0;
    for (const h of this.heat) {
      const d = Math.hypot(x - h.x, y - h.y);
      if (d < h.r) {
        const f = 1 - d / h.r;
        sum += h.power * f * f;
      }
    }
    return sum;
  };

  warmthAt(x: number, y: number): number {
    return this.warmth(x, y);
  }

  step(dtIn: number, nowMs: number): void {
    const dt = clamp(dtIn, 0, 0.05);
    if (dt <= 0) return;
    this.nowMs = nowMs;
    this.time += dt;
    const cfg = this.cfg;

    this.tracker.smooth(dt, nowMs);
    this.surfaces = buildSurfaces(this.W, this.H, this.tracker.windows.values(), this.taskbars);

    this.windowPhysics(dt);
    spawnAmbient(this, dt);
    this.stepParticles(dt);
    this.stepProjectiles(dt);

    const raining = cfg.environment === "rain" || cfg.environment === "storm";
    this.acc.update(this.surfaces, cfg, this.active, dt, this.warmth, raining, (l) => this.dropOrphan(l));
    this.stepFrost(dt);
    this.streaks.update(
      dt,
      this.surfaces.filter((s) => s.kind === "window").map((s) => {
        const w = this.tracker.windows.get(s.id)!;
        return { id: w.id, w: w.w, h: w.h };
      }),
      cfg.glassStreaks && raining ? cfg.intensity : 0,
      cfg.profile.glassStreaks,
      this.rand,
    );

    if (cfg.environment === "storm") {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        this.flash = 0.55 + this.rand() * 0.4;
        this.nextFlash = 5 + this.rand() * 12;
      }
    }
    this.flash = Math.max(0, this.flash - dt * 2.4);
    for (const f of this.fog) {
      f.x += f.vx * dt * (0.4 + Math.abs(cfg.wind) * 2 + cfg.speed * 0.6);
      if (f.x - f.r > this.W) f.x = -f.r;
    }
  }

  // ---- window movement ---------------------------------------------------------------------------

  private windowPhysics(dt: number): void {
    const cfg = this.cfg;
    for (const w of this.tracker.windows.values()) {
      const layer = this.acc.get(w.id, "snow");
      const impulse = w.impulse;
      w.impulse = 0;
      if (!layer || this.active !== "snow") continue;
      if (layer.fh.total() < 1) continue;
      const sens = cfg.shakeSensitivity;
      const speed = Math.hypot(w.vx, w.vy);
      let frac = 0;
      if (speed > 160) frac += clamp((speed - 160) / 1500, 0, 1) * 0.5 * dt * sens;
      if (impulse > 2200) frac += clamp((impulse - 2200) / 24000, 0.02, 0.6) * sens;
      if (w.shake >= 3) frac += Math.min(1, (w.shake - 2) / 3) * 1.6 * dt * sens;
      if (frac > 0.001) this.releaseSnow(w, Math.min(0.95, frac));
    }
  }

  private releaseSnow(w: TrackedWindow, frac: number): void {
    const r = this.acc.release(w.id, frac, this.rand);
    if (!r) return;
    const { layer, chunks } = r;
    for (const c of chunks) {
      const vx = w.vx * 0.9;
      const vy = Math.max(28, w.vy * 0.55 + 22);
      const i = this.ps.spawn(K.Clump, layer.sx + c.x, layer.sy - c.top - 1, vx, vy, Math.sqrt(c.vol) * 0.9 + 1, 8, c.vol);
      if (i >= 0) {
        this.ps.ignore[i] = w.id;
        this.ps.ignoreT[i] = 0.45;
        this.ps.spin[i] = (this.rand() - 0.5) * 6;
      }
    }
  }

  /** A surface disappeared (window closed, minimised, maximised...): its snow tumbles down. */
  private dropOrphan(l: Layer): void {
    const taken = l.fh.takeFraction(1, this.rand, 6);
    for (const c of taken) {
      const i = this.ps.spawn(K.Clump, l.sx + c.x, l.sy - c.top - 1, (this.rand() - 0.5) * 50, 0, Math.sqrt(c.vol) * 0.9 + 1, 8, c.vol);
      if (i >= 0) this.ps.spin[i] = (this.rand() - 0.5) * 5;
    }
  }

  // ---- particles ---------------------------------------------------------------------------------

  private air(): Air {
    const t = this.time;
    const cfg = this.cfg;
    const gust = (Math.sin(t * 0.35) * 0.5 + Math.sin(t * 0.91 + 2) * 0.3) * cfg.turbulence * 70;
    return {
      windX: cfg.wind * 180 + gust,
      gravity: cfg.gravity,
      speed: cfg.speed,
      turbulence: cfg.turbulence,
      time: t,
      width: this.W,
      height: this.H,
    };
  }

  private stepParticles(dt: number): void {
    const ps = this.ps;
    const air = this.air();
    for (let i = ps.count - 1; i >= 0; i--) {
      const prevY = ps.y[i];
      if (!ps.advance(i, dt, air)) {
        ps.remove(i);
        continue;
      }
      if (ps.y[i] > prevY && this.collide(i, prevY)) ps.remove(i);
    }
  }

  private materialFor(k: Kind): Material | null {
    if (k === K.Snow || k === K.Clump) return "snow";
    if (k === K.Rain) return "water";
    if (k === K.Leaf) return "leaves";
    return null;
  }

  /** Returns true if the particle landed (and should be removed). */
  private collide(i: number, prevY: number): boolean {
    const ps = this.ps;
    const k = ps.kind[i] as Kind;
    const mat = this.materialFor(k);
    if (!mat) return false;
    const x = ps.x[i];
    const y = ps.y[i];
    let best: Surface | null = null;
    let bestTop = Infinity;
    for (const s of this.surfaces) {
      if (x < s.x || x > s.x + s.w || y < s.y - 70) continue;
      if (k === K.Leaf && s.kind === "window") continue;
      if (ps.variant[i] === 1 && (k === K.Snow || k === K.Rain) && s.kind === "window") continue; // falls in front of windows
      if (ps.ignoreT[i] > 0 && ps.ignore[i] === s.id) continue;
      if (!isVisibleAt(s, x)) continue;
      const top = s.y - (mat === this.active ? this.acc.heightAt(s, mat, x) : 0);
      if (prevY <= top && y >= top && top < bestTop) {
        best = s;
        bestTop = top;
      }
    }
    if (!best) return false;
    this.land(i, best, x, bestTop, k);
    return true;
  }

  private land(i: number, s: Surface, x: number, top: number, k: Kind): void {
    const ps = this.ps;
    const cfg = this.cfg;
    const size = ps.size[i];
    if (k === K.Snow || k === K.Clump) {
      const vol = k === K.Clump ? ps.mass[i] : size * size * 1.7 * cfg.accumulationRate;
      if (cfg.accumulate && this.active === "snow") {
        const spread = k === K.Clump ? clamp(Math.round(Math.sqrt(vol) / 2), 1, 5) : 1;
        // Released clumps are already-consolidated snow. Let them heap above the normal
        // snowfall depth cap so snow shaken from an upper window can still land on a full one.
        this.acc.deposit(s, "snow", x, vol, cfg, { spread, ignoreCap: k === K.Clump });
      }
      if (k === K.Clump) this.burst(x, top, clamp(Math.round(vol / 2.5), 2, 9), 0, 130);
      else if (size > 2.6 && this.rand() < 0.08) this.burst(x, top, 1, 0, 40);
    } else if (k === K.Rain) {
      if (s.kind !== "window" && cfg.puddles && this.active === "water") {
        this.acc.deposit(s, "water", x, size * 0.9, cfg, { spread: 1 });
        this.acc.addRipple(s, x, 5 + size * 4);
      }
      this.burst(x, top, 2, 1, 90);
    } else if (k === K.Leaf) {
      if (cfg.leafLitter && this.active === "leaves") this.acc.deposit(s, "leaves", x, size * size * 1.8, cfg, { spread: 1 });
    }
  }

  /** Small burst of short-lived droplets/snow dust. variant 0 = snow, 1 = water. */
  burst(x: number, y: number, n: number, variant: number, speed: number): void {
    for (let j = 0; j < n; j++) {
      const a = -Math.PI * (0.15 + this.rand() * 0.7);
      const v = speed * (0.35 + this.rand() * 0.65);
      this.ps.spawn(K.Splash, x, y - 1, Math.cos(a) * v, Math.sin(a) * v, 0.7 + this.rand() * 0.9, 0.3 + this.rand() * 0.35, 0, variant);
    }
  }

  // ---- projectiles (snowballs) -------------------------------------------------------------------

  launchBall(x: number, y: number, vx: number, vy: number): void {
    if (this.projectiles.length < 12) this.projectiles.push({ x, y, vx, vy, r: 7, trail: [] });
  }

  private stepProjectiles(dt: number): void {
    for (let n = this.projectiles.length - 1; n >= 0; n--) {
      const p = this.projectiles[n];
      const py = p.y;
      p.vy += 1100 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.trail.push(p.x, p.y);
      if (p.trail.length > 24) p.trail.splice(0, 2);
      let hit = false;
      if (p.vy > 0) {
        for (const s of this.surfaces) {
          if (p.x < s.x || p.x > s.x + s.w || !isVisibleAt(s, p.x)) continue;
          const top = s.y - this.acc.heightAt(s, "snow", p.x) - p.r * 0.5;
          if (py <= top && p.y >= top) {
            this.burst(p.x, top, 16, 0, 220);
            if (this.cfg.accumulate && this.active === "snow") this.acc.deposit(s, "snow", p.x, 18, this.cfg, { spread: 3 });
            hit = true;
            break;
          }
        }
      }
      if (hit || p.y > this.H + 40 || p.x < -60 || p.x > this.W + 60) this.projectiles.splice(n, 1);
    }
  }

  // ---- frost -------------------------------------------------------------------------------------

  private stepFrost(dt: number): void {
    const cfg = this.cfg;
    const cold = cfg.frost && (cfg.environment === "snow" || cfg.environment === "mist");
    const alive = new Set<number>();
    for (const s of this.surfaces) {
      if (s.kind !== "window") continue;
      const w = this.tracker.windows.get(s.id);
      if (!w) continue;
      alive.add(s.id);
      let f = this.frost.get(s.id);
      if (!f) this.frost.set(s.id, (f = new Frost(w.w, w.h, s.id)));
      f.resize(w.w, w.h);
      if (cold) f.grow(dt, 0.025 * cfg.frostIntensity);
      const speed = Math.hypot(w.vx, w.vy);
      const wipe = speed > 40 ? 0.5 * Math.min(1, speed / 300) : 0;
      const base = cold ? 0 : 0.03;
      if (wipe + base > 0 || this.heat.length) f.decay(dt, wipe + base, this.heat.length ? this.warmth : undefined, w.x, w.y);
    }
    for (const id of this.frost.keys()) if (!alive.has(id)) this.frost.delete(id);
  }

  /** True only when the pointer is over visible accumulated snow. */
  snowAt(x: number, y: number): boolean {
    if (this.active !== "snow") return false;
    for (const surface of this.surfaces) {
      if (x < surface.x || x > surface.x + surface.w || !isVisibleAt(surface, x)) continue;
      const layer = this.acc.get(surface.id, "snow");
      if (!layer) continue;
      const height = layer.fh.heightAt(x - surface.x);
      if (height > 0.8 && y >= surface.y - height - 5 && y <= surface.y + 4) return true;
    }
    return false;
  }

  /** Remove only accumulated snow under the pointer. */
  scoopSnow(x: number, y: number): number {
    if (!this.snowAt(x, y)) return 0;
    for (const surface of this.surfaces) {
      if (x < surface.x || x > surface.x + surface.w || !isVisibleAt(surface, x)) continue;
      const layer = this.acc.get(surface.id, "snow");
      if (!layer) continue;
      const lx = x - surface.x;
      if (y >= surface.y - layer.fh.heightAt(lx) - 6 && y <= surface.y + 4) return layer.fh.clearRange(lx - 8, lx + 8);
    }
    return 0;
  }

  /** Gently return a snowball to ground/taskbar accumulation. */
  placeSnowball(x: number, y: number, volume: number): void {
    let best: Surface | null = null;
    let bestTop = Infinity;
    for (const surface of this.surfaces) {
      if (surface.kind === "window" || x < surface.x || x > surface.x + surface.w || !isVisibleAt(surface, x)) continue;
      const top = surface.y - this.acc.heightAt(surface, "snow", x);
      if (top >= y - 24 && top < bestTop) { best = surface; bestTop = top; }
    }
    if (best && this.cfg.accumulate && this.active === "snow") this.acc.deposit(best, "snow", x, Math.max(12, volume), this.cfg, { spread: 3, ignoreCap: true });
  }

  /** Wipe frost near a screen point. */
  scrapeFrost(px: number, py: number, radius: number): void {
    for (const s of this.surfaces) {
      if (s.kind !== "window") continue;
      const w = this.tracker.windows.get(s.id);
      const f = this.frost.get(s.id);
      if (!w || !f) continue;
      if (px < w.x - radius - 12 || px > w.x + w.w + radius + 12 || py < w.y - radius - 12 || py > w.y + w.h + radius + 12) continue;
      f.scrape(px - w.x, py - w.y, radius);
    }
  }

  // ---- tools used by interactive objects ---------------------------------------------------------

  /** Push whatever currently accumulates (snow or leaves) with a blade. */
  pushMaterial(x0: number, x1: number, bladeBottom: number, dir: 1 | -1): number {
    if (!this.active || this.active === "water") return 0;
    return this.acc.push(this.surfaces, this.active, x0, x1, bladeBottom, dir, this.cfg);
  }

  /** Top of the nearest support below `fromY` at `x`, including accumulated material. */
  supportTop(x: number, fromY: number): number {
    let best = this.H;
    for (const s of this.surfaces) {
      if (x < s.x || x > s.x + s.w || !isVisibleAt(s, x)) continue;
      const mat = this.active;
      const top = s.y - (mat ? this.acc.heightAt(s, mat, x) : 0);
      if (s.y >= fromY - 4 && top < best) best = top;
    }
    return best;
  }

  /** Top edge (without material) of the nearest ground-class surface at x, or the screen bottom. */
  groundY(x: number): number {
    let best = this.H;
    for (const s of this.surfaces) {
      if (s.kind === "window") continue;
      if (x >= s.x && x <= s.x + s.w && s.y < best) best = s.y;
    }
    return best;
  }

  reset(): void {
    this.ps.clear();
    this.acc.clear();
    this.frost.clear();
    this.streaks.clear();
    this.projectiles = [];
    this.tracker = new WindowTracker();
    this.spawnCarry = 0;
    if (this.cfg) prefill(this);
  }

  stats(): { particles: number; windows: number; surfaces: number; layers: number } {
    return {
      particles: this.ps.count,
      windows: this.tracker.windows.size,
      surfaces: this.surfaces.length,
      layers: this.acc.layers.size,
    };
  }
}
