export type EnvironmentId = "snow" | "rain" | "storm" | "autumn" | "cherry" | "meadow" | "mist";
export type Material = "snow" | "water" | "leaves";
export type SurfaceKind = "window" | "taskbar" | "ground";
export type ProfileId = "low" | "balanced" | "high";
export type LightPalette = "warm" | "cool" | "multi";

/** Window information as reported by the Rust side (physical pixels, z = 0 is the top-most window). */
export interface NativeWindow {
  id: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  z: number;
  maximized: boolean;
  is_fullscreen: boolean;
  is_taskbar: boolean;
}
export interface DesktopState {
  windows: NativeWindow[];
}

/** A window converted into the overlay's local CSS-pixel space. */
export interface LocalWindow {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  maximized: boolean;
}
export interface TaskbarRect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A horizontal surface that particles can land on. y is the edge line; snow sits above it. */
export interface Surface {
  id: number;
  kind: SurfaceKind;
  x: number;
  y: number;
  w: number;
  z: number;
  /** Visible x-intervals [a0,b0,a1,b1,...] (not covered by a higher window). */
  vis: number[];
}

export interface ProfileLimits {
  fps: number;
  maxParticles: number;
  /** Canvas resolution multiplier relative to CSS pixels. */
  scale: number;
  /** Heightfield column width in px. */
  cell: number;
  pollMs: number;
  glassStreaks: number;
}

export interface EngineConfig {
  environment: EnvironmentId;
  intensity: number; // 0..1
  profile: ProfileLimits;
  size: number; // multiplier
  speed: number; // multiplier
  wind: number; // -1..1
  turbulence: number; // 0..1
  gravity: number; // multiplier
  opacity: number; // 0..1
  colour: [number, number, number];
  accumulate: boolean;
  maxDepth: number; // px
  accumulationRate: number; // multiplier
  melting: boolean;
  meltRate: number; // px / second
  shakeSensitivity: number; // multiplier
  glassStreaks: boolean;
  puddles: boolean;
  evaporation: number; // px / second
  leafLitter: boolean;
  frost: boolean;
  frostIntensity: number; // 0..1
  fairyLights: boolean;
  lightsPalette: LightPalette;
  lightsBrightness: number; // 0..1
}
