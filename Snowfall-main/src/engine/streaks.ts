export interface Drip {
  x: number;
  y: number;
  v: number;
  pause: number;
  trail: number;
  travel: number;
}

/** Raindrops running down window glass: slide, stick, slide again. Positions are window-local. */
export class GlassStreaks {
  map = new Map<number, Drip[]>();
  private carry = 0;

  update(
    dt: number,
    windows: Iterable<{ id: number; w: number; h: number }>,
    intensity: number,
    maxPerWindow: number,
    rand: () => number,
  ): void {
    const ids = new Set<number>();
    for (const w of windows) {
      ids.add(w.id);
      let list = this.map.get(w.id);
      if (!list) this.map.set(w.id, (list = []));
      const cap = Math.max(2, Math.round(maxPerWindow * Math.min(1, (w.w * w.h) / 500_000 + 0.15)));
      this.carry += dt * intensity * 3.2 * Math.min(1, (w.w * w.h) / 300_000 + 0.2);
      while (this.carry >= 1) {
        this.carry -= 1;
        if (list.length < cap && intensity > 0.02) {
          list.push({ x: 6 + rand() * Math.max(1, w.w - 12), y: rand() * w.h * 0.6, v: 0, pause: rand() * 1.2, trail: 0, travel: 0 });
        }
      }
      for (let i = list.length - 1; i >= 0; i--) {
        const d = list[i];
        if (d.pause > 0) {
          d.pause -= dt;
          d.v = 0;
          if (d.pause <= 0) d.v = 22 + rand() * 46;
          continue;
        }
        d.v *= Math.exp(-0.5 * dt);
        d.y += d.v * dt;
        d.travel += d.v * dt;
        d.trail = Math.min(46, d.trail + d.v * dt * 0.8);
        if (d.v < 4 || d.travel > 25 + rand() * 90) {
          d.pause = 0.4 + rand() * 2.4;
          d.travel = 0;
          d.trail *= 0.9;
        }
        if (d.y > w.h + 4) list.splice(i, 1);
      }
    }
    for (const id of this.map.keys()) if (!ids.has(id)) this.map.delete(id);
  }

  clear(): void {
    this.map.clear();
  }
}
