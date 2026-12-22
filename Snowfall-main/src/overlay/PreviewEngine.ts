import { Renderer } from "../engine/render/renderer";
import { World } from "../engine/world";
import { buildConfig } from "../settings/schema";
import { getSettings, subscribe } from "../settings/store";

/** Small live preview used on the Overview page: same engine, a synthetic window and taskbar. */
export class PreviewEngine {
  private world = new World(undefined, 900);
  private renderer = new Renderer();
  private ctx: CanvasRenderingContext2D;
  private layer: HTMLCanvasElement;
  private layerCtx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private off: () => void;

  constructor(private canvas: HTMLCanvasElement, private W = 440, private H = 250) {
    this.ctx = canvas.getContext("2d")!;
    canvas.width = W;
    canvas.height = H;
    this.layer = document.createElement("canvas");
    this.layer.width = W;
    this.layer.height = H;
    this.layerCtx = this.layer.getContext("2d")!;
    this.world.resize(W, H);
    this.off = subscribe(() => this.config());
    this.config();
    const win = { id: 1, x: W * 0.16, y: H * 0.36, w: W * 0.68, h: H * 0.42, z: 0, maximized: false };
    this.world.ingest([win], [{ id: 9, x: 0, y: H - 20, w: W, h: 20 }], performance.now());
  }

  private config(): void {
    const cfg = buildConfig(getSettings());
    this.world.setConfig({
      ...cfg,
      profile: { ...cfg.profile, maxParticles: 380, cell: 3 },
      maxDepth: Math.min(cfg.maxDepth, 9),
      accumulationRate: Math.max(cfg.accumulationRate, 0.6) * 2.2,
      size: cfg.size * 0.8,
      speed: cfg.speed * 0.8,
    });
  }

  start(): void {
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      if (t - this.last < 33) return;
      const dt = this.last ? (t - this.last) / 1000 : 0.033;
      this.last = t;
      this.world.ingest(
        [{ id: 1, x: this.W * 0.16, y: this.H * 0.36, w: this.W * 0.68, h: this.H * 0.42, z: 0, maximized: false }],
        [{ id: 9, x: 0, y: this.H - 20, w: this.W, h: 20 }],
        t,
      );
      this.world.step(dt, t);
      this.ctx.fillStyle = "#1b2128";
      this.ctx.fillRect(0, 0, this.W, this.H);
      this.ctx.fillStyle = "#262e37";
      this.ctx.fillRect(this.W * 0.16, this.H * 0.36, this.W * 0.68, this.H * 0.42);
      this.ctx.fillStyle = "#14181d";
      this.ctx.fillRect(0, this.H - 20, this.W, 20);
      // The renderer erases behind windows, so it draws to its own transparent layer first.
      this.renderer.draw(this.layerCtx, this.world);
      this.ctx.drawImage(this.layer, 0, 0);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.off();
  }
}
