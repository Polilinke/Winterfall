export const K = {
  Snow: 0,
  Rain: 1,
  Leaf: 2,
  Petal: 3,
  Firefly: 4,
  Clump: 5,
  Splash: 6,
  Ember: 7,
} as const;
export type Kind = (typeof K)[keyof typeof K];

export interface Air {
  /** Horizontal wind in px/s at this moment (already includes gusts). */
  windX: number;
  gravity: number;
  speed: number;
  turbulence: number;
  time: number;
  width: number;
  height: number;
}

/** Struct-of-arrays particle pool with swap-remove. */
export class ParticleSystem {
  count = 0;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly size: Float32Array;
  readonly rot: Float32Array;
  readonly spin: Float32Array;
  readonly phase: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly mass: Float32Array;
  readonly ignoreT: Float32Array;
  readonly ignore: Float64Array;
  readonly kind: Uint8Array;
  readonly variant: Uint8Array;

  constructor(readonly cap: number) {
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.vx = new Float32Array(cap);
    this.vy = new Float32Array(cap);
    this.size = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.spin = new Float32Array(cap);
    this.phase = new Float32Array(cap);
    this.age = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.mass = new Float32Array(cap);
    this.ignoreT = new Float32Array(cap);
    this.ignore = new Float64Array(cap);
    this.kind = new Uint8Array(cap);
    this.variant = new Uint8Array(cap);
  }

  spawn(kind: Kind, x: number, y: number, vx: number, vy: number, size: number, life = 1e9, mass = 0, variant = 0): number {
    if (this.count >= this.cap) return -1;
    const i = this.count++;
    this.kind[i] = kind;
    this.x[i] = x; this.y[i] = y;
    this.vx[i] = vx; this.vy[i] = vy;
    this.size[i] = size;
    this.rot[i] = 0; this.spin[i] = 0;
    this.phase[i] = Math.random() * 6.2832;
    this.age[i] = 0; this.life[i] = life;
    this.mass[i] = mass;
    this.ignoreT[i] = 0; this.ignore[i] = 0;
    this.variant[i] = variant;
    return i;
  }

  remove(i: number): void {
    const last = --this.count;
    if (i === last) return;
    this.kind[i] = this.kind[last];
    this.variant[i] = this.variant[last];
    this.x[i] = this.x[last]; this.y[i] = this.y[last];
    this.vx[i] = this.vx[last]; this.vy[i] = this.vy[last];
    this.size[i] = this.size[last];
    this.rot[i] = this.rot[last]; this.spin[i] = this.spin[last];
    this.phase[i] = this.phase[last];
    this.age[i] = this.age[last]; this.life[i] = this.life[last];
    this.mass[i] = this.mass[last];
    this.ignoreT[i] = this.ignoreT[last]; this.ignore[i] = this.ignore[last];
  }

  countKind(kind: Kind): number {
    let n = 0;
    for (let i = 0; i < this.count; i++) if (this.kind[i] === kind) n++;
    return n;
  }

  clear(): void {
    this.count = 0;
  }

  /** Delta-time based integration: stable across frame rates. Returns false when the particle should be removed. */
  advance(i: number, dt: number, air: Air): boolean {
    this.age[i] += dt;
    if (this.age[i] > this.life[i]) return false;
    if (this.ignoreT[i] > 0) this.ignoreT[i] -= dt;
    const k = this.kind[i];
    const size = this.size[i];
    const t = air.time;
    const ph = this.phase[i];
    const sway = (amp: number, freq: number) => Math.sin(t * freq + ph) * amp * air.turbulence;

    switch (k) {
      case K.Snow: {
        const vt = (26 + size * 15) * air.speed * air.gravity;
        this.vy[i] += (vt - this.vy[i]) * (1 - Math.exp(-1.6 * dt));
        const target = air.windX * (0.55 + 0.45 / (0.6 + size * 0.5)) + sway(34, 1.6) + sway(16, 3.1);
        this.vx[i] += (target - this.vx[i]) * (1 - Math.exp(-1.3 * dt));
        break;
      }
      case K.Rain: {
        const vt = (620 + size * 130) * air.speed * Math.sqrt(air.gravity);
        this.vy[i] += (vt - this.vy[i]) * (1 - Math.exp(-6 * dt));
        this.vx[i] += (air.windX * 1.25 - this.vx[i]) * (1 - Math.exp(-5 * dt));
        break;
      }
      case K.Leaf: {
        const vt = (46 + size * 3) * air.speed * air.gravity;
        this.vy[i] += (vt - this.vy[i]) * (1 - Math.exp(-1.0 * dt));
        const flutter = sway(70, 1.1) + sway(30, 2.3);
        this.vx[i] += (air.windX * 1.25 + flutter - this.vx[i]) * (1 - Math.exp(-1.1 * dt));
        this.vy[i] += Math.cos(t * 1.3 + ph) * 30 * air.turbulence * dt;
        this.rot[i] += this.spin[i] * dt;
        break;
      }
      case K.Petal: {
        const vt = (30 + size * 4) * air.speed * air.gravity;
        this.vy[i] += (vt - this.vy[i]) * (1 - Math.exp(-1.0 * dt));
        this.vx[i] += (air.windX * 1.1 + sway(55, 1.3) - this.vx[i]) * (1 - Math.exp(-1.2 * dt));
        this.rot[i] += this.spin[i] * dt;
        break;
      }
      case K.Firefly: {
        this.vx[i] += (Math.sin(t * 0.7 + ph) * 22 + Math.sin(t * 1.9 + ph * 2) * 10 - this.vx[i]) * (1 - Math.exp(-1.5 * dt));
        this.vy[i] += (Math.cos(t * 0.6 + ph * 1.3) * 16 - this.vy[i]) * (1 - Math.exp(-1.5 * dt));
        if (this.x[i] < -20) this.x[i] = air.width + 10;
        if (this.x[i] > air.width + 20) this.x[i] = -10;
        if (this.y[i] < air.height * 0.35) this.vy[i] += 14 * dt;
        if (this.y[i] > air.height * 0.97) this.vy[i] -= 20 * dt;
        break;
      }
      case K.Clump: {
        this.vy[i] += 900 * air.gravity * dt;
        this.vx[i] *= Math.exp(-0.25 * dt);
        this.rot[i] += this.spin[i] * dt;
        break;
      }
      case K.Splash: {
        this.vy[i] += 620 * air.gravity * dt;
        this.vx[i] *= Math.exp(-1.2 * dt);
        break;
      }
      case K.Ember: {
        this.vy[i] -= 26 * dt;
        this.vx[i] += (Math.sin(t * 3 + ph) * 14 - this.vx[i]) * (1 - Math.exp(-2 * dt));
        break;
      }
    }
    this.x[i] += this.vx[i] * dt;
    this.y[i] += this.vy[i] * dt;

    if (this.y[i] > air.height + 60) return false;
    if (k !== K.Firefly && (this.x[i] < -120 || this.x[i] > air.width + 120)) return false;
    return true;
  }
}
