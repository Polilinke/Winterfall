/* Headless checks for the snow engine. Run with: npm test */
import { defaultEngineConfig } from "../src/engine/config";
import { mulberry32 } from "../src/engine/math";
import { K } from "../src/engine/particles";
import { World } from "../src/engine/world";
import type { EngineConfig, LocalWindow, TaskbarRect } from "../src/engine/types";

let failures = 0;
function check(name: string, ok: boolean, detail = ""): void {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? "  (" + detail + ")" : ""));
  if (!ok) failures++;
}

const W = 1600, H = 900;
const taskbar: TaskbarRect = { id: 9001, x: 0, y: H - 48, w: W, h: 48 };
const win = (id: number, x: number, y: number, w: number, h: number, z: number): LocalWindow => ({ id, x, y, w, h, z, maximized: false });

function makeWorld(cfg: EngineConfig, wins: LocalWindow[], seed = 7): World {
  const world = new World(mulberry32(seed));
  world.resize(W, H);
  world.setConfig(cfg);
  world.ingest(wins, [taskbar], 0);
  return world;
}

/** Advance `seconds` of simulated time at 40 fps while re-sampling windows at ~16 Hz. */
let maxCount = 0;
function run(world: World, seconds: number, wins: () => LocalWindow[], startMs = 0): number {
  let now = startMs;
  const dt = 1 / 40;
  for (let t = 0; t < seconds; t += dt) {
    now += dt * 1000;
    if (Math.round(now / 1000 * 40) % 3 === 0) world.ingest(wins(), [taskbar], now);
    world.step(dt, now);
    if (world.ps.count > maxCount) maxCount = world.ps.count;
  }
  return now;
}
const snowVol = (w: World, id: number) => w.acc.get(id, "snow")?.fh.total() ?? 0;
const snowMax = (w: World, id: number) => w.acc.get(id, "snow")?.fh.max() ?? 0;

// 1. Snow accumulates on a stationary window, on the taskbar, and stays put.
{
  const wins = [win(1, 300, 300, 700, 400, 0)];
  const world = makeWorld(defaultEngineConfig({ intensity: 0.8 }), wins);
  let now = run(world, 45, () => wins);
  const v1 = snowVol(world, 1), tb = snowVol(world, -1000);
  check("snow accumulates on a window top edge", v1 > 700, "volume " + v1.toFixed(0));
  check("snow accumulates on the taskbar's upper edge", tb > 2000, "volume " + tb.toFixed(0));
  check("accumulation is irregular (ridges, not a flat slab)", (() => {
    const fh = world.acc.get(1, "snow")!.fh; let mn = 1e9, mx = 0;
    for (let i = 10; i < fh.n - 10; i++) { mn = Math.min(mn, fh.h[i]); mx = Math.max(mx, fh.h[i]); }
    return mx - mn > 1.0;
  })());
  now = run(world, 5, () => wins, now);
  const before = snowVol(world, 1);
  world.cfg = { ...world.cfg, intensity: 0 };
  now = run(world, 20, () => wins, now);
  const after = snowVol(world, 1);
  check("snow does not disappear when nothing moves", after > before * 0.97, before.toFixed(0) + " -> " + after.toFixed(0));
  check("snow depth stays within the configured maximum", snowMax(world, 1) <= 14 * 1.3 + 3, "max " + snowMax(world, 1).toFixed(1));
  check("particle count stays bounded", maxCount <= 1400 + 300, "peak " + maxCount);
}

// 1b. A stationary window and the taskbar become visibly dusted within five seconds.
{
  const wins = [win(7, 260, 260, 720, 420, 0)];
  const world = makeWorld(defaultEngineConfig({ intensity: 0.58 }), wins, 17);
  run(world, 5, () => wins);
  check("a stationary window gets visible baseline snow within five seconds", snowMax(world, 7) >= 0.55, "max " + snowMax(world, 7).toFixed(2));
  check("the taskbar top edge also gets snow within five seconds", snowMax(world, -1000) >= 0.55, "max " + snowMax(world, -1000).toFixed(2));
}

// 2. Covered edges collect nothing.
{
  const lower = win(1, 300, 300, 700, 300, 5);
  const upper = win(2, 500, 200, 300, 500, 0); // covers the middle of the lower window's top edge
  const wins = [lower, upper];
  const world = makeWorld(defaultEngineConfig({ intensity: 0.8 }), wins);
  run(world, 40, () => wins);
  const fh = world.acc.get(1, "snow")!.fh;
  const hidden = fh.heightAt(250 + 0); // local x for screen x 550, which lies under `upper`
  const visibleSide = fh.heightAt(100);
  check("a higher window hides the covered part of an edge", hidden < 0.2 && visibleSide > 1, "covered " + hidden.toFixed(2) + ", open " + visibleSide.toFixed(2));
}

// 3. Moving gently keeps snow, shaking releases it, and released snow lands on a lower window.
{
  const base = win(1, 300, 200, 600, 300, 0);
  const low = win(2, 250, 560, 800, 240, 5);
  let bx = 300, by = 200;
  const wins = () => [{ ...base, x: bx, y: by }, low];
  const world = makeWorld(defaultEngineConfig({ intensity: 1 }), wins());
  let now = run(world, 40, wins);
  const full = snowVol(world, 1);
  const lowBefore = snowVol(world, 2);
  // gentle slide: ~70 px/s
  for (let t = 0; t < 3; t += 1 / 40) { bx += 70 / 40; now = run(world, 1 / 40, wins, now); }
  const afterSlide = snowVol(world, 1);
  check("slow, smooth movement keeps the snow on the window", afterSlide > full * 0.93, full.toFixed(0) + " -> " + afterSlide.toFixed(0));
  // violent shaking
  let clumps = 0;
  for (let t = 0; t < 2; t += 1 / 40) {
    bx = 300 + Math.sin(t * 28) * 90;
    now = run(world, 1 / 40, wins, now);
    clumps = Math.max(clumps, world.ps.countKind(K.Clump));
  }
  now = run(world, 0.5, wins, now);
  const afterShake = snowVol(world, 1);
  check("shaking a window releases snow", afterShake < afterSlide * 0.6 && clumps > 3, "volume " + afterSlide.toFixed(0) + " -> " + afterShake.toFixed(0) + ", clumps " + clumps);
  bx = 300;
  world.cfg = { ...world.cfg, intensity: 0 };
  now = run(world, 6, wins, now);
  const lowAfter = snowVol(world, 2);
  check("released snow lands on the window below", lowAfter > lowBefore + 80, lowBefore.toFixed(0) + " -> " + lowAfter.toFixed(0));
}

// 4. A window that vanishes drops its snow.
{
  let present = true;
  const wins = () => (present ? [win(1, 300, 300, 700, 300, 0)] : []);
  const world = makeWorld(defaultEngineConfig({ intensity: 0.8 }), wins());
  let now = run(world, 35, wins);
  const had = snowVol(world, 1);
  present = false;
  now = run(world, 0.6, wins, now);
  const clumps = world.ps.countKind(K.Clump);
  check("closing a window releases its snow as falling clumps", had > 500 && clumps > 3 && !world.acc.get(1, "snow"), "had " + had.toFixed(0) + ", clumps " + clumps);
  run(world, 8, wins, now);
  check("those clumps settle on the taskbar", snowVol(world, -1000) > had * 0.3, "taskbar " + snowVol(world, -1000).toFixed(0));
}

// 5. Melting is gradual.
{
  const wins = [win(1, 300, 300, 700, 400, 0)];
  const world = makeWorld(defaultEngineConfig({ intensity: 0.8 }), wins);
  let now = run(world, 35, () => wins);
  const before = snowVol(world, 1);
  world.cfg = { ...world.cfg, intensity: 0, melting: true, meltRate: 0.3 };
  now = run(world, 5, () => wins, now);
  const mid = snowVol(world, 1);
  now = run(world, 60, () => wins, now);
  const end = snowVol(world, 1);
  check("melting reduces snow gradually, not instantly", mid < before && mid > before * 0.6 && end < mid, before.toFixed(0) + " -> " + mid.toFixed(0) + " -> " + end.toFixed(0));
}

// 6. Rain puddles on the taskbar but not on windows; leaves pile on the taskbar.
{
  const wins = [win(1, 300, 300, 700, 400, 0)];
  const world = makeWorld(defaultEngineConfig({ environment: "rain", intensity: 0.8 }), wins);
  run(world, 30, () => wins);
  const water = world.acc.get(-1000, "water")?.fh.total() ?? 0;
  const onWindow = world.acc.get(1, "water")?.fh.total() ?? 0;
  check("rainwater gathers along the taskbar", water > 150, "volume " + water.toFixed(0));
  check("rain only splashes on window tops (no puddles)", onWindow === 0);
  check("rain streaks run down window glass", (world.streaks.map.get(1)?.length ?? 0) > 0);
  const leaves = makeWorld(defaultEngineConfig({ environment: "autumn", intensity: 1 }), wins);
  run(leaves, 90, () => wins);
  const pile = leaves.acc.get(-1000, "leaves")?.fh.total() ?? 0;
  check("autumn leaves pile up along the taskbar", pile > 600 && !leaves.acc.get(1, "leaves"), "volume " + pile.toFixed(0));
}

// 7. Taskbar absent -> ground surface at the screen edge; plough-style push clears and heaps.
{
  const wins: LocalWindow[] = [];
  const world = new World(mulberry32(3));
  world.resize(W, H);
  world.setConfig(defaultEngineConfig({ intensity: 1 }));
  world.ingest(wins, [], 0);
  let now = 0;
  for (let t = 0; t < 40; t += 1 / 40) { now += 25; world.step(1 / 40, now); }
  const ground = world.acc.get(-2000, "snow");
  check("exposed desktop edge collects snow when there is no taskbar", !!ground && ground.fh.total() > 1500);
  const before = ground!.fh.heightAt(800);
  const moved = world.pushMaterial(790, 812, H, 1);
  const after = ground!.fh.heightAt(800), ahead = ground!.fh.heightAt(822);
  check("a blade clears a path and heaps snow ahead of it", moved > 0 && after < 0.1 && ahead > before, "path " + before.toFixed(1) + " -> " + after.toFixed(1) + ", pile " + ahead.toFixed(1));
}

// 8. Frame-rate independence: similar totals at 30 and 120 fps.
{
  const wins = [win(1, 300, 300, 700, 400, 0)];
  const totals: number[] = [];
  for (const fps of [30, 120]) {
    const world = makeWorld(defaultEngineConfig({ intensity: 0.8 }), wins, 11);
    let now = 0;
    for (let t = 0; t < 30; t += 1 / fps) { now += 1000 / fps; world.step(1 / fps, now); }
    totals.push(snowVol(world, -1000) + snowVol(world, 1));
  }
  const ratio = totals[0] / totals[1];
  check("accumulation is stable across frame rates", ratio > 0.7 && ratio < 1.4, "30fps " + totals[0].toFixed(0) + " vs 120fps " + totals[1].toFixed(0));
}

if (failures) { console.log("\n" + failures + " check(s) failed"); process.exit(1); }
console.log("\nAll engine checks passed");
