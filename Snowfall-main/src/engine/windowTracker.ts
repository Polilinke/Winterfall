import type { LocalWindow } from "./types";

export interface TrackedWindow {
  id: number;
  z: number;
  maximized: boolean;
  /** Smoothed position/size used for drawing and surfaces. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Latest raw sample. */
  tx: number;
  ty: number;
  tw: number;
  th: number;
  /** Smoothed velocity (px/s) and the velocity before the latest sample. */
  vx: number;
  vy: number;
  pvx: number;
  pvy: number;
  /** Largest acceleration (px/s^2) seen since the physics step last consumed it. */
  impulse: number;
  /** Direction reversals in the last ~0.9 s. */
  shake: number;
  moving: boolean;
  lastSample: number;
  lastSeen: number;
  reversals: number[];
  dirX: number;
  dirY: number;
}

const REVERSAL_SPEED = 220;
const SHAKE_WINDOW_MS = 900;

export class WindowTracker {
  windows = new Map<number, TrackedWindow>();

  /** Feed a fresh native sample. `now` is in milliseconds. */
  ingest(list: LocalWindow[], now: number, onGone?: (w: TrackedWindow) => void): void {
    const seen = new Set<number>();
    for (const l of list) {
      seen.add(l.id);
      let t = this.windows.get(l.id);
      if (!t) {
        t = {
          id: l.id, z: l.z, maximized: l.maximized,
          x: l.x, y: l.y, w: l.w, h: l.h,
          tx: l.x, ty: l.y, tw: l.w, th: l.h,
          vx: 0, vy: 0, pvx: 0, pvy: 0, impulse: 0, shake: 0, moving: false,
          lastSample: now, lastSeen: now, reversals: [], dirX: 0, dirY: 0,
        };
        this.windows.set(l.id, t);
        continue;
      }
      t.z = l.z;
      t.maximized = l.maximized;
      t.lastSeen = now;
      const dt = (now - t.lastSample) / 1000;
      if (dt >= 0.012) {
        const resizing = Math.abs(l.w - t.tw) > 1 || Math.abs(l.h - t.th) > 1;
        if (resizing) {
          // Resizing from the left/top edge moves x/y without moving the window; do not treat it as motion.
          t.pvx = t.vx; t.pvy = t.vy;
          t.vx *= 0.5; t.vy *= 0.5;
        } else {
          const rvx = (l.x - t.tx) / dt;
          const rvy = (l.y - t.ty) / dt;
          t.pvx = t.vx; t.pvy = t.vy;
          t.vx += (rvx - t.vx) * 0.6;
          t.vy += (rvy - t.vy) * 0.6;
          const accel = Math.hypot((t.vx - t.pvx) / dt, (t.vy - t.pvy) / dt);
          if (accel > t.impulse) t.impulse = accel;
          this.detectReversals(t, now);
        }
        t.tx = l.x; t.ty = l.y; t.tw = l.w; t.th = l.h;
        t.lastSample = now;
      }
    }
    for (const [id, t] of this.windows) {
      if (!seen.has(id) && now - t.lastSeen > 250) {
        this.windows.delete(id);
        onGone?.(t);
      }
    }
  }

  private detectReversals(t: TrackedWindow, now: number): void {
    const dx = Math.abs(t.vx) > REVERSAL_SPEED ? Math.sign(t.vx) : 0;
    const dy = Math.abs(t.vy) > REVERSAL_SPEED ? Math.sign(t.vy) : 0;
    if (dx !== 0) {
      if (t.dirX !== 0 && dx !== t.dirX) t.reversals.push(now);
      t.dirX = dx;
    }
    if (dy !== 0) {
      if (t.dirY !== 0 && dy !== t.dirY) t.reversals.push(now);
      t.dirY = dy;
    }
  }

  /** Advance smoothing; call every frame. */
  smooth(dt: number, now: number): void {
    const k = 1 - Math.exp(-dt * 26);
    for (const t of this.windows.values()) {
      t.x += (t.tx - t.x) * k;
      t.y += (t.ty - t.y) * k;
      t.w += (t.tw - t.w) * k;
      t.h += (t.th - t.h) * k;
      if (now - t.lastSample > 160) {
        const decay = Math.exp(-dt * 7);
        t.pvx = t.vx; t.pvy = t.vy;
        t.vx *= decay; t.vy *= decay;
      }
      if (t.reversals.length) t.reversals = t.reversals.filter((r) => now - r < SHAKE_WINDOW_MS);
      t.shake = t.reversals.length;
      t.moving = Math.hypot(t.vx, t.vy) > 30;
    }
  }

  anyMoving(): boolean {
    for (const t of this.windows.values()) if (t.moving) return true;
    return false;
  }
}
