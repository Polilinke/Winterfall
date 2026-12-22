import type { Layer } from "../accumulation";
import { K } from "../particles";
import type { World } from "../world";
import { drawFairyLights, drawFrost, drawStreaks } from "./drawEffects";
import { drawLeafLitter, drawSnow, drawWater } from "./drawMaterials";
import { Sprites } from "./sprites";

const LEAF_COLOURS = ["#c4572b", "#d98b2b", "#a63c24", "#e0b341", "#8a6a2f"];
const PETAL_COLOURS = ["#f7c6d4", "#f3a9c0", "#fde0e8"];

/**
 * Draws a World. Layering (back to front): ground, windows (each one first hides whatever lies beneath it),
 * taskbar, optional extras such as interactive objects, then falling particles and screen-wide effects.
 */
export class Renderer {
  readonly sprites = new Sprites();

  draw(ctx: CanvasRenderingContext2D, world: World, extras?: (ctx: CanvasRenderingContext2D) => void): void {
    const { W, H, cfg } = world;
    ctx.clearRect(0, 0, W, H);

    const layersFor = (id: number): Layer[] => {
      const out: Layer[] = [];
      for (const m of ["snow", "water", "leaves"] as const) {
        const l = world.acc.get(id, m);
        if (l && m === world.active) out.push(l);
      }
      return out;
    };
    const paintLayer = (l: Layer) => {
      // Window accumulation is confined to the exposed top-edge strip and its visible
      // horizontal intervals; it must never paint into the window interior or over a
      // higher window covering part of this edge.
      if (l.kind === "window") {
        ctx.save();
        ctx.beginPath();
        const depth = Math.max(4, l.fh.max() + 3);
        for (let i = 0; i < l.vis.length; i += 2) {
          ctx.rect(l.vis[i], l.sy - depth, l.vis[i + 1] - l.vis[i], depth + 2);
        }
        ctx.clip();
      }
      if (l.material === "snow") drawSnow(ctx, l, cfg.opacity, cfg.colour);
      else if (l.material === "water") drawWater(ctx, l, world.acc.ripples.get(l.id), world.time);
      else drawLeafLitter(ctx, l);
      if (l.kind === "window") ctx.restore();
    };

    // Ground (screen bottom edge, only when no taskbar sits there).
    for (const s of world.surfaces) if (s.kind === "ground") layersFor(s.id).forEach(paintLayer);

    // Windows back to front. Every window hides what was drawn beneath it.
    const wins = [...world.tracker.windows.values()].sort((a, b) => b.z - a.z);
    const surfaceById = new Map(world.surfaces.map((s) => [s.id, s]));
    for (const w of wins) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000";
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.globalCompositeOperation = "source-over";
      const s = surfaceById.get(w.id);
      if (!s) continue;
      layersFor(w.id).forEach(paintLayer);
      if (cfg.fairyLights) drawFairyLights(ctx, s, this.sprites, cfg.lightsPalette, cfg.lightsBrightness, world.time);
      const f = world.frost.get(w.id);
      if (f) drawFrost(ctx, f, w.x, w.y);
      const drips = world.streaks.map.get(w.id);
      if (drips) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(w.x, w.y, w.w, w.h);
        ctx.clip();
        drawStreaks(ctx, drips, w.x, w.y);
        ctx.restore();
      }
    }

    // The taskbar is above every window.
    for (const s of world.surfaces) if (s.kind === "taskbar") layersFor(s.id).forEach(paintLayer);

    // Keep interactive desktop objects visible, but clip atmospheric overlays to
    // exposed desktop space. Falling leaves/snow, fog and projectiles must not paint
    // across the interior of any application window.
    extras?.(ctx);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    for (const w of world.tracker.windows.values()) ctx.rect(w.x, w.y, w.w, w.h);
    ctx.clip("evenodd");
    this.drawFog(ctx, world);
    this.drawParticles(ctx, world);
    this.drawProjectiles(ctx, world);
    if (world.flash > 0.01) {
      ctx.fillStyle = `rgba(214,224,255,${world.flash * 0.3})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  private drawFog(ctx: CanvasRenderingContext2D, world: World): void {
    if (!world.fog.length) return;
    const sprite = this.sprites.fog();
    for (const f of world.fog) {
      ctx.globalAlpha = Math.min(1, f.a * (0.4 + world.cfg.intensity * 1.6) * world.cfg.opacity * 2);
      ctx.drawImage(sprite, f.x - f.r, f.y - f.r * 0.55, f.r * 2, f.r * 1.1);
    }
    ctx.globalAlpha = 1;
  }

  private drawParticles(ctx: CanvasRenderingContext2D, world: World): void {
    const { ps, cfg } = world;
    const flake = this.sprites.soft(cfg.colour);
    const dust = this.sprites.soft([245, 250, 255]);
    const t = world.time;

    const rainThin: number[] = [];
    const rainThick: number[] = [];
    const leaves: number[][] = LEAF_COLOURS.map(() => []);
    const petals: number[][] = PETAL_COLOURS.map(() => []);
    const clumps: number[] = [];
    const splashSnow: number[] = [];
    const splashWater: number[] = [];

    for (let i = 0; i < ps.count; i++) {
      const x = ps.x[i];
      const y = ps.y[i];
      const s = ps.size[i];
      switch (ps.kind[i]) {
        case K.Snow: {
          const r = s * 1.9;
          ctx.globalAlpha = Math.min(1, (0.45 + s * 0.17) * cfg.opacity);
          ctx.drawImage(flake, x - r, y - r, r * 2, r * 2);
          break;
        }
        case K.Rain: {
          const len = 10 + s * 7;
          const dx = (ps.vx[i] / Math.max(1, ps.vy[i])) * len;
          (s > 1.2 ? rainThick : rainThin).push(x, y, x - dx, y - len);
          break;
        }
        case K.Leaf: leaves[ps.variant[i] % LEAF_COLOURS.length].push(x, y, s, ps.rot[i]); break;
        case K.Petal: petals[ps.variant[i] % PETAL_COLOURS.length].push(x, y, s, ps.rot[i]); break;
        case K.Clump: clumps.push(x, y, s); break;
        case K.Splash: {
          const a = 1 - ps.age[i] / ps.life[i];
          (ps.variant[i] === 1 ? splashWater : splashSnow).push(x, y, s * (0.5 + 0.5 * a));
          break;
        }
        default: break;
      }
    }
    ctx.globalAlpha = 1;

    const strokeBatch = (pts: number[], style: string, width: number) => {
      if (!pts.length) return;
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let j = 0; j < pts.length; j += 4) {
        ctx.moveTo(pts[j], pts[j + 1]);
        ctx.lineTo(pts[j + 2], pts[j + 3]);
      }
      ctx.stroke();
    };
    strokeBatch(rainThin, `rgba(190,215,240,${0.38 * cfg.opacity + 0.05})`, 1);
    strokeBatch(rainThick, `rgba(200,224,248,${0.5 * cfg.opacity + 0.05})`, 1.5);

    const ellipses = (pts: number[], fill: string, ratio: number) => {
      if (!pts.length) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let j = 0; j < pts.length; j += 4) {
        ctx.moveTo(pts[j] + pts[j + 2], pts[j + 1]);
        ctx.ellipse(pts[j], pts[j + 1], pts[j + 2], pts[j + 2] * ratio, pts[j + 3], 0, Math.PI * 2);
      }
      ctx.fill();
    };
    ctx.globalAlpha = Math.min(1, 0.55 + cfg.opacity * 0.45);
    leaves.forEach((p, i) => ellipses(p, LEAF_COLOURS[i], 0.52));
    petals.forEach((p, i) => ellipses(p, PETAL_COLOURS[i], 0.6));
    ctx.globalAlpha = 1;

    const dots = (pts: number[], fill: string, scale: number) => {
      if (!pts.length) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let j = 0; j < pts.length; j += 3) {
        const r = pts[j + 2] * scale;
        ctx.moveTo(pts[j] + r, pts[j + 1]);
        ctx.arc(pts[j], pts[j + 1], r, 0, Math.PI * 2);
      }
      ctx.fill();
    };
    dots(clumps, `rgba(246,251,255,${0.95 * cfg.opacity})`, 1);
    dots(splashSnow, "rgba(246,251,255,0.85)", 1);
    dots(splashWater, "rgba(190,218,244,0.8)", 1);
    void dust;

    // Additive glows: fireflies and embers.
    ctx.globalCompositeOperation = "lighter";
    const ff = this.sprites.glow("214,255,140");
    const ember = this.sprites.glow("255,150,60");
    for (let i = 0; i < ps.count; i++) {
      const k = ps.kind[i];
      if (k === K.Firefly) {
        const pulse = 0.3 + 0.7 * Math.max(0, Math.sin(t * 1.6 + ps.phase[i] * 3));
        ctx.globalAlpha = pulse * cfg.opacity;
        const r = 6 + ps.size[i] * 5;
        ctx.drawImage(ff, ps.x[i] - r, ps.y[i] - r, r * 2, r * 2);
      } else if (k === K.Ember) {
        ctx.globalAlpha = (1 - ps.age[i] / ps.life[i]) * 0.9;
        const r = 3 + ps.size[i] * 2;
        ctx.drawImage(ember, ps.x[i] - r, ps.y[i] - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, world: World): void {
    for (const p of world.projectiles) {
      for (let j = 0; j < p.trail.length; j += 2) {
        ctx.globalAlpha = (j / p.trail.length) * 0.35;
        ctx.fillStyle = "#e9f6ff";
        ctx.beginPath();
        ctx.arc(p.trail[j], p.trail[j + 1], 2 + (j / p.trail.length) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(p.x - 2, p.y - 2, 1, p.x, p.y, p.r);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(1, "#bcd6e8");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
