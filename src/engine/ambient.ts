import { clamp } from "./math";
import { K, type Kind } from "./particles";
import { envInfo } from "./environments";
import type { World } from "./world";

interface Spawnable {
  kind: Kind;
  lifetime: (w: World) => number;
  make: (w: World, atTop: boolean) => void;
}

const area = (w: World) => clamp((w.W * w.H) / (1920 * 1080), 0.35, 1.3);

const spawnSnow = (w: World, atTop: boolean) => {
  const r = w.rand();
  const size = (0.9 + Math.pow(r, 2.2) * 2.6) * w.cfg.size;
  const drift = w.cfg.wind * 260;
  const x = -w.W * 0.1 - Math.max(0, drift) + w.rand() * (w.W * 1.2 + Math.abs(drift));
  const y = atTop ? -8 - w.rand() * 30 : w.rand() * w.H;
  // ~35% of flakes fall in front of windows and can only settle on the taskbar / desktop edge,
  // so the taskbar still collects snow underneath large windows.
  w.ps.spawn(K.Snow, x, y, w.cfg.wind * 80, 20 + w.rand() * 30, size, 1e9, 0, w.rand() < 0.35 ? 1 : 0);
};

const spawnRain = (w: World, atTop: boolean) => {
  const size = 0.8 + w.rand() * 0.9;
  const drift = w.cfg.wind * 300;
  const x = -w.W * 0.1 - Math.max(0, drift) + w.rand() * (w.W * 1.2 + Math.abs(drift));
  const y = atTop ? -20 - w.rand() * 60 : w.rand() * w.H;
  w.ps.spawn(K.Rain, x, y, w.cfg.wind * 230, 500 + w.rand() * 100, size, 1e9, 0, w.rand() < 0.5 ? 1 : 0);
};

const spawnLeaf = (w: World, atTop: boolean) => {
  const size = 4.5 + w.rand() * 3.5;
  const x = -w.W * 0.05 + w.rand() * w.W * 1.1;
  const y = atTop ? -12 - w.rand() * 40 : w.rand() * w.H;
  const i = w.ps.spawn(K.Leaf, x, y, w.cfg.wind * 60, 20, size, 1e9, 0, Math.floor(w.rand() * 5));
  if (i >= 0) w.ps.spin[i] = (w.rand() - 0.5) * 5;
};

const spawnPetal = (w: World, atTop: boolean) => {
  const size = 3 + w.rand() * 2.6;
  const x = -w.W * 0.05 + w.rand() * w.W * 1.1;
  const y = atTop ? -12 - w.rand() * 40 : w.rand() * w.H;
  const i = w.ps.spawn(K.Petal, x, y, w.cfg.wind * 50, 18, size, 1e9, 0, Math.floor(w.rand() * 3));
  if (i >= 0) w.ps.spin[i] = (w.rand() - 0.5) * 6;
};

const spawnFirefly = (w: World) => {
  w.ps.spawn(K.Firefly, w.rand() * w.W, w.H * (0.45 + w.rand() * 0.5), 0, 0, 1.6 + w.rand() * 1.2);
};

const TABLE: Partial<Record<string, Spawnable>> = {
  snow: { kind: K.Snow, lifetime: (w) => (w.H + 100) / (56 * w.cfg.speed * w.cfg.gravity), make: spawnSnow },
  rain: { kind: K.Rain, lifetime: (w) => (w.H + 100) / (650 * w.cfg.speed), make: spawnRain },
  storm: { kind: K.Rain, lifetime: (w) => (w.H + 100) / (650 * w.cfg.speed), make: spawnRain },
  autumn: { kind: K.Leaf, lifetime: (w) => (w.H + 100) / (50 * w.cfg.speed * w.cfg.gravity), make: spawnLeaf },
  cherry: { kind: K.Petal, lifetime: (w) => (w.H + 100) / (34 * w.cfg.speed * w.cfg.gravity), make: spawnPetal },
  meadow: { kind: K.Firefly, lifetime: () => 30, make: (w) => spawnFirefly(w) },
};

export function targetCount(w: World): number {
  const info = envInfo(w.cfg.environment);
  return Math.round(w.cfg.profile.maxParticles * info.density * w.cfg.intensity * area(w));
}

/** Keep the number of ambient particles near the target for the current environment. */
export function spawnAmbient(w: World, dt: number): void {
  const def = TABLE[w.cfg.environment];
  if (!def) return;
  const target = targetCount(w);
  const alive = w.ps.countKind(def.kind);
  if (def.kind === K.Firefly) {
    for (let i = alive; i < target; i++) def.make(w, false);
    // Remove surplus gently when intensity drops.
    if (alive > target + 2) {
      for (let i = w.ps.count - 1; i >= 0 && w.ps.countKind(K.Firefly) > target; i--) if (w.ps.kind[i] === K.Firefly) w.ps.remove(i);
    }
    return;
  }
  const rate = target / Math.max(2, def.lifetime(w));
  w.spawnCarry += rate * dt;
  let guard = 60;
  while (w.spawnCarry >= 1 && guard-- > 0) {
    w.spawnCarry -= 1;
    if (alive < target && w.ps.count < w.cfg.profile.maxParticles + 300) def.make(w, true);
  }
  if (w.spawnCarry > 8) w.spawnCarry = 8;
}

/** Fill the screen immediately so changing environment does not start from an empty desktop. */
export function prefill(w: World): void {
  const def = TABLE[w.cfg.environment];
  if (!def) return;
  const target = targetCount(w);
  for (let i = 0; i < target * 0.9; i++) def.make(w, false);
}

export function mainKindOf(env: string): Kind | null {
  return TABLE[env]?.kind ?? null;
}
