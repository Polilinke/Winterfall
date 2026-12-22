/** Generated ambient sound (filtered noise + a low tone). Lives in the main window so it keeps playing while hidden. */
export const SOUND_PROFILES: Record<string, { label: string; cutoff: number; noise: number; tone: number; level: number }> = {
  "winter-wind": { label: "Winter wind", cutoff: 520, noise: 0.055, tone: 68, level: 0.026 },
  rain: { label: "Rain", cutoff: 1650, noise: 0.145, tone: 92, level: 0.018 },
  forest: { label: "Forest", cutoff: 2450, noise: 0.045, tone: 118, level: 0.022 },
  "summer-night": { label: "Summer night", cutoff: 3200, noise: 0.035, tone: 174, level: 0.014 },
  fireplace: { label: "Fireplace", cutoff: 780, noise: 0.105, tone: 74, level: 0.03 },
  ocean: { label: "Ocean", cutoff: 1150, noise: 0.12, tone: 58, level: 0.025 },
  "night-crickets": { label: "Night crickets", cutoff: 3800, noise: 0.025, tone: 220, level: 0.012 },
  cafe: { label: "Cafe", cutoff: 2100, noise: 0.075, tone: 130, level: 0.016 },
  "soft-river": { label: "Soft river", cutoff: 2800, noise: 0.085, tone: 104, level: 0.018 },
  "white-noise": { label: "White noise", cutoff: 5200, noise: 0.16, tone: 110, level: 0.008 },
};

export const profileForEnvironment = (env: string): string =>
  env === "rain" || env === "storm" ? "rain" : env === "mist" ? "forest" : env === "meadow" ? "summer-night" : env === "autumn" ? "forest" : "winter-wind";

interface Engine {
  ctx: AudioContext;
  nodes: AudioScheduledSourceNode[];
  master: GainNode;
  filter: BiquadFilterNode;
  noiseGain: GainNode;
  tone: OscillatorNode;
  toneGain: GainNode;
}

let engine: Engine | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const onSoundChange = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const isPlaying = () => engine !== null;

export function setProfile(profile: string): void {
  if (!engine) return;
  const p = SOUND_PROFILES[profile] ?? SOUND_PROFILES["winter-wind"];
  const now = engine.ctx.currentTime;
  engine.filter.frequency.setTargetAtTime(p.cutoff, now, 1.8);
  engine.noiseGain.gain.setTargetAtTime(p.noise, now, 2.2);
  engine.tone.frequency.setTargetAtTime(p.tone, now, 2.5);
  engine.toneGain.gain.setTargetAtTime(p.level, now, 2.5);
}

export function setVolume(volume: number): void {
  if (engine) engine.master.gain.setTargetAtTime(volume / 100, engine.ctx.currentTime, 0.3);
}

export async function start(profile: string, volume: number): Promise<void> {
  if (engine) return;
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.connect(master);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.2;
  const noise = ctx.createBufferSource();
  const noiseGain = ctx.createGain();
  noise.buffer = buffer;
  noise.loop = true;
  noise.connect(noiseGain);
  noiseGain.connect(filter);
  const tone = ctx.createOscillator();
  const toneGain = ctx.createGain();
  tone.type = "sine";
  tone.connect(toneGain);
  toneGain.connect(master);
  engine = { ctx, nodes: [noise, tone], master, filter, noiseGain, tone, toneGain };
  setProfile(profile);
  noise.start();
  tone.start();
  master.gain.setTargetAtTime(volume / 100, ctx.currentTime, 1.1);
  notify();
}

export async function stop(): Promise<void> {
  const e = engine;
  if (!e) return;
  engine = null;
  e.master.gain.setTargetAtTime(0, e.ctx.currentTime, 0.4);
  notify();
  window.setTimeout(() => {
    e.nodes.forEach((n) => {
      try { n.stop(); } catch { /* already stopped */ }
    });
    void e.ctx.close();
  }, 1400);
}
