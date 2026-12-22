import type { EnvironmentId, Material } from "./types";

export interface EnvironmentInfo {
  id: EnvironmentId;
  label: string;
  blurb: string;
  /** What gathers on windows / taskbar in this environment. */
  material: Material | null;
  /** Share of the particle budget used at 100% intensity. */
  density: number;
}

export const ENVIRONMENTS: EnvironmentInfo[] = [
  { id: "snow", label: "Snow", blurb: "Snow settles on window edges and the taskbar", material: "snow", density: 1 },
  { id: "rain", label: "Rain", blurb: "Streaks on glass, puddles along the taskbar", material: "water", density: 0.85 },
  { id: "storm", label: "Storm", blurb: "Heavy rain with distant lightning", material: "water", density: 1 },
  { id: "autumn", label: "Autumn", blurb: "Leaves pile up along the taskbar", material: "leaves", density: 0.1 },
  { id: "cherry", label: "Cherry blossom", blurb: "Petals drifting on the breeze", material: null, density: 0.16 },
  { id: "meadow", label: "Summer meadow", blurb: "Fireflies in warm air", material: null, density: 0.035 },
  { id: "mist", label: "Mist", blurb: "Slow banks of fog", material: null, density: 0 },
];

export const envInfo = (id: EnvironmentId): EnvironmentInfo =>
  ENVIRONMENTS.find((e) => e.id === id) ?? ENVIRONMENTS[0];
