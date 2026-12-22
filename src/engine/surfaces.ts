import type { Surface, TaskbarRect } from "./types";
import type { TrackedWindow } from "./windowTracker";

export const TASKBAR_Z = -1;
export const GROUND_Z = 1_000_000;
export const GROUND_ID = -2000;

/** Remove the intervals in `cuts` from [s0,s1]; returns flat [a0,b0,a1,b1,...]. */
export function subtractIntervals(s0: number, s1: number, cuts: [number, number][]): number[] {
  cuts.sort((p, q) => p[0] - q[0]);
  const out: number[] = [];
  let cursor = s0;
  for (const [a, b] of cuts) {
    if (b <= cursor) continue;
    if (a >= s1) break;
    if (a > cursor) out.push(cursor, a);
    cursor = Math.max(cursor, b);
    if (cursor >= s1) break;
  }
  if (cursor < s1) out.push(cursor, s1);
  return out;
}

export function isVisibleAt(s: Surface, x: number): boolean {
  const v = s.vis;
  for (let i = 0; i < v.length; i += 2) if (x >= v[i] && x <= v[i + 1]) return true;
  return false;
}

/**
 * Build the list of surfaces for one monitor.
 * Window tops that are covered by a higher window are clipped through `vis`.
 */
export function buildSurfaces(
  W: number,
  H: number,
  windows: Iterable<TrackedWindow>,
  taskbars: TaskbarRect[],
): Surface[] {
  const all = [...windows];
  const out: Surface[] = [];

  let hasBottomTaskbar = false;
  taskbars.forEach((tb, i) => {
    if (tb.y > H * 0.5 && tb.h >= 16 && tb.w >= W * 0.4) {
      hasBottomTaskbar = true;
      out.push({ id: -1000 - i, kind: "taskbar", x: tb.x, y: tb.y, w: tb.w, z: TASKBAR_Z, vis: [tb.x, tb.x + tb.w] });
    }
  });
  if (!hasBottomTaskbar) {
    out.push({ id: GROUND_ID, kind: "ground", x: 0, y: H, w: W, z: GROUND_Z, vis: [0, W] });
  }

  for (const w of all) {
    const eligible = w.w >= 120 && !w.maximized && w.y > 3 && w.y < H - 6 && w.x + w.w > 0 && w.x < W;
    if (!eligible) continue;
    out.push({ id: w.id, kind: "window", x: w.x, y: w.y, w: w.w, z: w.z, vis: [] });
  }

  for (const s of out) {
    if (s.kind === "taskbar") continue; // the taskbar is above every window
    const cuts: [number, number][] = [];
    for (const o of all) {
      if (o.z >= s.z || o.id === s.id) continue;
      if (o.y <= s.y + 0.5 && o.y + o.h >= s.y - 0.5) cuts.push([o.x, o.x + o.w]);
    }
    s.vis = subtractIntervals(s.x, s.x + s.w, cuts);
  }
  return out;
}
