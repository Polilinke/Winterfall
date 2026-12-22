import type { ObjectId, ObjectState } from "../settings/schema";
import { clamp } from "./math";
import type { World } from "./world";

export interface ObjectMeta {
  label: string;
  hint: string;
  w: number;
  h: number;
  /** Rests on a surface and snaps to one when dropped. */
  grounded: boolean;
}

export const OBJECT_META: Record<ObjectId, ObjectMeta> = {
  plough: { label: "Snowplough", hint: "Drag it along an edge to push snow, or click to send it across the screen.", w: 84, h: 44, grounded: true },
  snowball: { label: "Snowballs", hint: "Pull the snowball back and release to throw. Drag the mound to move it.", w: 46, h: 34, grounded: true },
  snowman: { label: "Snowman", hint: "Click to build it up. Drag to place it.", w: 56, h: 84, grounded: true },
  globe: { label: "Snow globe", hint: "Click or shake it with the mouse. Drag to place it.", w: 56, h: 70, grounded: true },
  tree: { label: "Christmas tree", hint: "Click to switch the lights on or off. Drag to place it.", w: 64, h: 96, grounded: true },
  fireplace: { label: "Fireplace", hint: "Warms and melts snow nearby. Click to light or put out the fire.", w: 76, h: 60, grounded: true },
  scraper: { label: "Frost scraper", hint: "Drag it across a window edge to clear frost.", w: 54, h: 24, grounded: false },
  lantern: { label: "Lantern", hint: "Click to light or dim it. Drag to place it.", w: 30, h: 52, grounded: false },
  jar: { label: "Firefly jar", hint: "Fireflies drift around the jar. Drag to place it.", w: 36, h: 46, grounded: true },
};

export const OBJECT_IDS = Object.keys(OBJECT_META) as ObjectId[];

export interface Item {
  id: ObjectId;
  x: number;
  y: number;
  w: number;
  h: number;
  grabbed: boolean;
  aiming: boolean;
  gx: number;
  gy: number;
  startX: number;
  startY: number;
  moved: boolean;
  dir: 1 | -1;
  driving: boolean;
  aimX: number;
  aimY: number;
  agitation: number;
  lastMoveT: number;
  /** Snow globe flakes: x, y, vx, vy in globe-local px. */
  flakes: Float32Array;
}

export interface ObjectHooks {
  save(id: ObjectId, x: number, y: number): void;
  click(id: ObjectId): void;
}

const GLOBE_R = 22;
const FLAKES = 56;

export class ObjectController {
  items = new Map<ObjectId, Item>();
  private W = 0;
  private H = 0;

  constructor(private world: World, private hooks: ObjectHooks) {}

  /** Reconcile runtime items with the saved settings for this display. */
  sync(objs: Record<ObjectId, ObjectState>, monitor: number, W: number, H: number): void {
    this.W = W;
    this.H = H;
    let slot = 0;
    for (const id of OBJECT_IDS) {
      const st = objs[id];
      const mine = st.enabled && st.monitor === monitor;
      let it = this.items.get(id);
      if (!mine) {
        if (it) this.items.delete(id);
        slot++;
        continue;
      }
      const meta = OBJECT_META[id];
      if (!it) {
        it = {
          id, x: 0, y: 0, w: meta.w, h: meta.h, grabbed: false, aiming: false, gx: 0, gy: 0, startX: 0, startY: 0,
          moved: false, dir: 1, driving: false, aimX: 0, aimY: 0, agitation: 0, lastMoveT: 0,
          flakes: new Float32Array(FLAKES * 4),
        };
        this.items.set(id, it);
        this.resetFlakes(it);
        it.x = -9999;
      }
      if (!it.grabbed && !it.driving) {
        if (st.x !== null && st.y !== null) {
          it.x = clamp(st.x, 20, W - 20);
          it.y = clamp(st.y, 20, H - 20);
        } else {
          it.x = 120 + slot * 120;
          it.y = this.world.groundY(it.x) - meta.h / 2;
        }
      }
      slot++;
    }
  }

  private resetFlakes(it: Item): void {
    for (let i = 0; i < FLAKES; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * (GLOBE_R - 4);
      it.flakes[i * 4] = Math.cos(a) * r;
      it.flakes[i * 4 + 1] = GLOBE_R - 4 - Math.random() * 3;
      it.flakes[i * 4 + 2] = 0;
      it.flakes[i * 4 + 3] = 0;
    }
  }

  ballPos(it: Item): { x: number; y: number } {
    return { x: it.x, y: it.y - 8 };
  }

  /** Top-most object under the pointer. */
  hit(px: number, py: number, pad = 4): ObjectId | null {
    let found: ObjectId | null = null;
    for (const it of this.items.values()) {
      if (Math.abs(px - it.x) <= it.w / 2 + pad && Math.abs(py - it.y) <= it.h / 2 + pad) found = it.id;
    }
    return found;
  }

  anyHeld(): boolean {
    for (const it of this.items.values()) if (it.grabbed || it.aiming) return true;
    return false;
  }

  down(id: ObjectId, px: number, py: number): void {
    const it = this.items.get(id);
    if (!it) return;
    it.startX = px;
    it.startY = py;
    it.moved = false;
    if (id === "snowball") {
      const b = this.ballPos(it);
      if (Math.hypot(px - b.x, py - b.y) < 16) {
        it.aiming = true;
        it.aimX = px;
        it.aimY = py;
        return;
      }
    }
    it.grabbed = true;
    it.driving = false;
    it.gx = px - it.x;
    it.gy = py - it.y;
  }

  move(px: number, py: number): void {
    for (const it of this.items.values()) {
      if (it.aiming) {
        const b = this.ballPos(it);
        const dx = px - b.x;
        const dy = py - b.y;
        const d = Math.hypot(dx, dy);
        const k = d > 110 ? 110 / d : 1;
        it.aimX = b.x + dx * k;
        it.aimY = b.y + dy * k;
        it.moved = true;
        continue;
      }
      if (!it.grabbed) continue;
      if (Math.hypot(px - it.startX, py - it.startY) > 4) it.moved = true;
      if (!it.moved) continue;
      const nx = clamp(px - it.gx, 20, this.W - 20);
      const ny = clamp(py - it.gy, 20, this.H - 20);
      const dx = nx - it.x;
      if (Math.abs(dx) > 0.5) it.dir = dx > 0 ? 1 : -1;
      if (it.id === "plough") this.plough(it, dx);
      if (it.id === "scraper") this.world.scrapeFrost(nx, ny, 34);
      if (it.id === "globe") it.agitation = Math.min(1.5, it.agitation + Math.hypot(dx, ny - it.y) * 0.02);
      it.x = nx;
      it.y = ny;
    }
  }

  up(px: number, py: number): void {
    void px;
    void py;
    for (const it of this.items.values()) {
      if (it.aiming) {
        it.aiming = false;
        const b = this.ballPos(it);
        const vx = (b.x - it.aimX) * 7;
        const vy = (b.y - it.aimY) * 7;
        if (Math.hypot(vx, vy) > 120) this.world.launchBall(b.x, b.y, vx, vy);
        continue;
      }
      if (!it.grabbed) continue;
      it.grabbed = false;
      if (!it.moved) {
        if (it.id === "plough") {
          it.driving = !it.driving;
          if (it.driving) it.dir = it.x < this.W / 2 ? 1 : -1;
        } else if (it.id === "globe") it.agitation = 1.2;
        this.hooks.click(it.id);
        continue;
      }
      if (OBJECT_META[it.id].grounded) {
        const bottom = it.y + it.h / 2;
        const top = this.world.supportTop(it.x, bottom - 40);
        if (top - bottom < 90 && top - bottom > -40) it.y = top - it.h / 2;
      }
      this.hooks.save(it.id, it.x, it.y);
    }
  }

  private plough(it: Item, dx: number): void {
    const oldFront = it.x + it.dir * (it.w / 2);
    const nextFront = oldFront + dx;
    // Sweep the blade's full horizontal travel, with a small overlap so slow drags
    // still collect snow. The accumulator carries the material ahead of the blade.
    const x0 = Math.min(oldFront, nextFront) - 5;
    const x1 = Math.max(oldFront, nextFront) + 5;
    if (x1 - x0 < 12) {
      const centre = (x0 + x1) / 2;
      this.world.pushMaterial(centre - 6, centre + 6, it.y + it.h / 2, it.dir);
    } else {
      this.world.pushMaterial(x0, x1, it.y + it.h / 2, it.dir);
    }
  }

  update(dt: number, nowMs: number): void {
    const heat: { x: number; y: number; r: number; power: number }[] = [];
    for (const it of this.items.values()) {
      if (it.driving) {
        const speed = 150;
        const nx = it.x + it.dir * speed * dt;
        this.plough(it, nx - it.x);
        it.x = nx;
        const g = this.world.supportTop(it.x, it.y + it.h / 2 - 30);
        it.y += (g - it.h / 2 - it.y) * Math.min(1, dt * 12);
        if (it.x > this.W - 50 || it.x < 50) {
          it.driving = false;
          this.hooks.save(it.id, it.x, it.y);
        }
      }
      if (it.id === "globe") this.stepGlobe(it, dt);
      if (it.id === "fireplace") heat.push({ x: it.x, y: it.y, r: 240, power: 1 });
    }
    void nowMs;
    this.world.heat = this.fireLit ? heat : [];
  }

  fireLit = true;

  private stepGlobe(it: Item, dt: number): void {
    it.agitation = Math.max(0, it.agitation - dt * 0.35);
    const f = it.flakes;
    for (let i = 0; i < FLAKES; i++) {
      const o = i * 4;
      if (it.agitation > 0.05) {
        f[o + 2] += (Math.random() - 0.5) * 520 * it.agitation * dt;
        f[o + 3] += (Math.random() - 0.7) * 520 * it.agitation * dt;
      }
      f[o + 3] += 34 * dt;
      f[o + 2] *= Math.exp(-1.6 * dt);
      f[o + 3] *= Math.exp(-0.9 * dt);
      f[o] += f[o + 2] * dt;
      f[o + 1] += f[o + 3] * dt;
      const r = Math.hypot(f[o], f[o + 1]);
      const lim = GLOBE_R - 3;
      if (r > lim) {
        f[o] *= lim / r;
        f[o + 1] *= lim / r;
        f[o + 2] *= -0.3;
        f[o + 3] *= -0.3;
      }
    }
  }
}
