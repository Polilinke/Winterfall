import type { ProfileId, ProfileLimits } from "./types";

export const PROFILES: Record<ProfileId, ProfileLimits> = {
  low: { fps: 24, maxParticles: 650, scale: 0.75, cell: 4, pollMs: 160, glassStreaks: 8 },
  balanced: { fps: 40, maxParticles: 1400, scale: 1, cell: 3, pollMs: 100, glassStreaks: 16 },
  high: { fps: 60, maxParticles: 2600, scale: 1, cell: 3, pollMs: 66, glassStreaks: 28 },
};
