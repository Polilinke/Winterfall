import { defaultEngineConfig } from "../engine/config";
import { PROFILES } from "../engine/profiles";
import { hexToRgb } from "../engine/math";
import type { EngineConfig, EnvironmentId, LightPalette, ProfileId } from "../engine/types";

export type ObjectId = "plough" | "snowball" | "snowman" | "globe" | "tree" | "fireplace" | "scraper" | "lantern" | "jar";
export type ThemeId = "winter" | "autumn" | "spring" | "summer";
export type TreeScheme = "warm" | "cool" | "multi";

export interface ObjectState {
  enabled: boolean;
  /** Index of the display the object lives on. */
  monitor: number;
  /** Centre position in that display's CSS pixels; null means "use the default spot". */
  x: number | null;
  y: number | null;
}

export interface Settings {
  version: 2;
  active: boolean;
  snowMode: boolean;
  environment: EnvironmentId;
  intensity: number; // 0..100
  profile: ProfileId;

  size: number; // %
  speed: number; // %
  wind: number; // -100..100
  turbulence: number; // 0..100
  gravity: number; // %
  opacity: number; // %
  colour: string;

  accumulate: boolean;
  maxDepth: number; // px
  accumulationRate: number; // %
  melting: boolean;
  meltRate: number; // 1..100 => 0.01..1 px/s
  shakeSensitivity: number; // %

  glassStreaks: boolean;
  puddles: boolean;
  evaporation: number; // 1..100 => 0.01..1 px/s
  leafLitter: boolean;

  frost: boolean;
  frostIntensity: number; // 0..100

  fairyLights: boolean;
  lightsPalette: LightPalette;
  lightsBrightness: number; // 0..100

  objects: Record<ObjectId, ObjectState>;
  snowman: { stage: 1 | 2 | 3; hat: boolean; scarf: boolean; nose: boolean; buttons: boolean };
  tree: { lights: boolean; scheme: TreeScheme };
  lantern: { lit: boolean };
  fireplace: { lit: boolean };

  theme: ThemeId;
  wallpaperCollection: "all" | ThemeId | "imported";
  sound: { profile: string; volume: number; followsEnvironment: boolean };

  monitors: Record<number, boolean>;
  batterySaver: boolean;
  seasonalAuto: boolean;
  launchAtStartup: boolean;
}

const obj = (enabled = false): ObjectState => ({ enabled, monitor: 0, x: null, y: null });

export const DEFAULT_SETTINGS: Settings = {
  version: 2,
  active: true,
  snowMode: false,
  environment: "snow",
  intensity: 58,
  profile: "balanced",
  size: 100,
  speed: 100,
  wind: 0,
  turbulence: 40,
  gravity: 100,
  opacity: 90,
  colour: "#eaf6ff",
  accumulate: true,
  maxDepth: 14,
  accumulationRate: 100,
  melting: false,
  meltRate: 25,
  shakeSensitivity: 100,
  glassStreaks: true,
  puddles: true,
  evaporation: 25,
  leafLitter: true,
  frost: false,
  frostIntensity: 45,
  fairyLights: false,
  lightsPalette: "warm",
  lightsBrightness: 80,
  objects: {
    plough: obj(), snowball: obj(), snowman: obj(), globe: obj(), tree: obj(),
    fireplace: obj(), scraper: obj(), lantern: obj(), jar: obj(),
  },
  snowman: { stage: 3, hat: true, scarf: true, nose: true, buttons: true },
  tree: { lights: true, scheme: "warm" },
  lantern: { lit: true },
  fireplace: { lit: true },
  theme: "winter",
  wallpaperCollection: "all",
  sound: { profile: "winter-wind", volume: 30, followsEnvironment: true },
  monitors: {},
  batterySaver: true,
  seasonalAuto: false,
  launchAtStartup: false,
};

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === "object" && v !== null && !Array.isArray(v);

/** Recursively merge `src` onto `base`, keeping only keys that exist in `base` (drops stale fields). */
export function mergeKnown<T>(base: T, src: unknown): T {
  if (!isPlain(base) || !isPlain(src)) return (src === undefined ? base : (typeof src === typeof base ? src : base)) as T;
  const out: Plain = { ...base };
  for (const k of Object.keys(base)) {
    if (!(k in src)) continue;
    const b = (base as Plain)[k];
    const nullable = (k === "x" || k === "y") && src[k] === null;
    out[k] = isPlain(b) ? mergeKnown(b, src[k]) : nullable || typeof src[k] === typeof b || b === null ? src[k] : b;
  }
  if (isPlain(src.monitors) && isPlain(base) && "monitors" in base) out.monitors = { ...(base as Plain).monitors as Plain, ...(src.monitors as Plain) };
  return out as T;
}

/** Bring older saved settings (pre-rebuild "winterfall-settings") into the new shape. */
export function migrateV1(old: Plain): Partial<Settings> {
  const out: Partial<Settings> = {};
  const envs = ["snow", "rain", "storm", "autumn", "cherry", "meadow", "mist"];
  if (typeof old.scene === "string" && envs.includes(old.scene)) out.environment = old.scene as EnvironmentId;
  if (typeof old.intensity === "number") out.intensity = old.intensity;
  if (typeof old.active === "boolean") out.active = old.active;
  if (typeof old.performance === "string") {
    const p = old.performance.toLowerCase();
    if (p === "low" || p === "balanced" || p === "high") out.profile = p;
  }
  if (typeof old.wind === "number") out.wind = old.wind;
  if (typeof old.particleColor === "string") out.colour = old.particleColor;
  if (typeof old.melting === "boolean") out.melting = old.melting;
  if (typeof old.accumulationDepth === "number") out.maxDepth = old.accumulationDepth;
  if (typeof old.frostEnabled === "boolean") out.frost = old.frostEnabled;
  if (typeof old.fairyLights === "boolean") out.fairyLights = old.fairyLights;
  return out;
}

export function buildConfig(s: Settings, forceLow = false): EngineConfig {
  const profile = PROFILES[forceLow ? "low" : s.profile];
  return defaultEngineConfig({
    environment: s.environment,
    intensity: s.intensity / 100,
    profile,
    size: s.size / 100,
    speed: s.speed / 100,
    wind: s.wind / 100,
    turbulence: s.turbulence / 100,
    gravity: s.gravity / 100,
    opacity: s.opacity / 100,
    colour: hexToRgb(s.colour),
    accumulate: s.accumulate,
    maxDepth: s.maxDepth,
    accumulationRate: s.accumulationRate / 100,
    melting: s.melting,
    meltRate: s.meltRate / 100,
    shakeSensitivity: s.shakeSensitivity / 100,
    glassStreaks: s.glassStreaks,
    puddles: s.puddles,
    evaporation: s.evaporation / 100,
    leafLitter: s.leafLitter,
    frost: s.frost,
    frostIntensity: s.frostIntensity / 100,
    fairyLights: s.fairyLights,
    lightsPalette: s.lightsPalette,
    lightsBrightness: s.lightsBrightness / 100,
  });
}
