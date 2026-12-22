import { PROFILES } from "./profiles";
import type { EngineConfig } from "./types";

export function defaultEngineConfig(over: Partial<EngineConfig> = {}): EngineConfig {
  return {
    environment: "snow",
    intensity: 0.58,
    profile: PROFILES.balanced,
    size: 1,
    speed: 1,
    wind: 0,
    turbulence: 0.4,
    gravity: 1,
    opacity: 0.9,
    colour: [234, 246, 255],
    accumulate: true,
    maxDepth: 14,
    accumulationRate: 1,
    melting: false,
    meltRate: 0.25,
    shakeSensitivity: 1,
    glassStreaks: true,
    puddles: true,
    evaporation: 0.25,
    leafLitter: true,
    frost: false,
    frostIntensity: 0.45,
    fairyLights: false,
    lightsPalette: "warm",
    lightsBrightness: 0.8,
    ...over,
  };
}
