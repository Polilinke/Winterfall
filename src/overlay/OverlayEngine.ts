import { emit, listen } from "@tauri-apps/api/event";
import { cursorPosition, getCurrentWindow } from "@tauri-apps/api/window";
import { drawObjects } from "../engine/render/drawObjects";
import { Renderer } from "../engine/render/renderer";
import { ObjectController, type ObjectHooks } from "../engine/objects";
import type { DesktopState, LocalWindow, TaskbarRect } from "../engine/types";
import { World } from "../engine/world";
import { buildConfig, type ObjectId } from "../settings/schema";
import { getSettings, patchSettings, subscribe } from "../settings/store";
import { getDesktopState, getPowerStatus } from "./native";

export interface Diagnostics {
  monitor: number;
  fps: number;
  windows: number;
  surfaces: number;
  particles: number;
  visible: boolean;
  suppressed: boolean;
  error: string;
}

/**
 * One instance runs in every overlay window (one per display). It owns the World, polls the native
 * window list, renders to a canvas and manages click-through so only objects under the cursor take input.
 */
export class OverlayEngine {
  private world = new World();
  private renderer = new Renderer();
  private ctx: CanvasRenderingContext2D;
  private win = getCurrentWindow();
  private origin = { x: 0, y: 0 };
  private dpr = 1;
  private canvasScale = 1;
  private cssW = 0;
  private cssH = 0;
  private raf = 0;
  private last = 0;
  private frames = 0;
  private visible = true;
  private suppressed = false;
  private fsVotes = 0;
  private paused = false;
  private lowBattery = false;
  private ignoring = true;
  private hover: ObjectId | null = null;
  private snowHold: { x: number; y: number; volume: number; started: number; formed: boolean; lastX: number; lastY: number; lastT: number; vx: number; vy: number } | null = null;
  private snowmanStack: { x: number; y: number; count: number } | null = null;
  private error = "";
  private stopped = false;
  private timers: number[] = [];
  private unsub: (() => void)[] = [];
  private ctl: ObjectController;

  constructor(private canvas: HTMLCanvasElement, private monitor: number) {
    this.ctx = canvas.getContext("2d")!;
    const hooks: ObjectHooks = {
      save: (id, x, y) => patchSettings({ objects: { [id]: { x, y } } } as never),
      click: (id) => this.onObjectClick(id),
    };
    this.ctl = new ObjectController(this.world, hooks);
  }

  start(): void {
    document.documentElement.classList.add("overlay-mode");
    this.measure();
    this.applySettings();
    this.unsub.push(subscribe(() => this.applySettings()));
    window.addEventListener("resize", this.onResize);
    this.canvas.addEventListener("pointerdown", this.onDown);
    this.canvas.addEventListener("pointermove", this.onMove);
    this.canvas.addEventListener("pointerup", this.onUp);
    this.canvas.addEventListener("pointercancel", this.onUp);
    void listen<boolean>("snowfall://paused", (e) => (this.paused = !!e.payload)).then((f) => this.unsub.push(f));

    void this.refreshGeometry();
    this.every(1500, () => void this.refreshGeometry());
    this.every(1500, () => this.emitDiagnostics());
    this.every(50, () => void this.pollCursor());
    this.every(60000, () => void this.pollPower());
    void this.pollPower();
    void this.poll();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.timers.forEach((t) => window.clearInterval(t));
    window.removeEventListener("resize", this.onResize);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onUp);
    this.unsub.forEach((f) => f());
    document.documentElement.classList.remove("overlay-mode");
  }

  private every(ms: number, fn: () => void): void {
    this.timers.push(window.setInterval(fn, ms));
  }

  // ---- configuration ------------------------------------------------------------------------------

  private applySettings(): void {
    const s = getSettings();
    const cfg = buildConfig(s, this.lowBattery && s.batterySaver);
    this.world.setConfig(cfg);
    this.ctl.fireLit = s.fireplace.lit;
    this.ctl.sync(s.objects, this.monitor, this.cssW, this.cssH);
    const scale = Math.min(this.dpr, 1.25) * cfg.profile.scale;
    if (Math.abs(scale - this.canvasScale) > 0.01) this.resizeCanvas();
    this.setVisible(s.active && (s.monitors[this.monitor] ?? true) && !this.suppressed);
  }

  private measure(): void {
    this.dpr = window.devicePixelRatio || 1;
    this.cssW = window.innerWidth;
    this.cssH = window.innerHeight;
    this.resizeCanvas();
  }

  private resizeCanvas(): void {
    const cfg = this.world.cfg;
    const scale = Math.min(this.dpr, 1.25) * (cfg ? cfg.profile.scale : 1);
    this.canvasScale = scale;
    this.canvas.width = Math.max(1, Math.round(this.cssW * scale));
    this.canvas.height = Math.max(1, Math.round(this.cssH * scale));
    this.world.resize(this.cssW, this.cssH);
  }

  private onResize = (): void => {
    this.measure();
    this.ctl.sync(getSettings().objects, this.monitor, this.cssW, this.cssH);
  };

  private async refreshGeometry(): Promise<void> {
    try {
      const p = await this.win.outerPosition();
      this.origin = { x: p.x, y: p.y };
      const dpr = window.devicePixelRatio || 1;
      if (Math.abs(dpr - this.dpr) > 0.001 || window.innerWidth !== this.cssW || window.innerHeight !== this.cssH) this.measure();
    } catch (e) {
      this.error = "geometry: " + String(e);
    }
  }

  private setVisible(v: boolean): void {
    if (v === this.visible) return;
    this.visible = v;
    if (v) {
      void this.win.show().catch((e) => (this.error = "show: " + String(e)));
      this.last = 0;
      if (!this.raf) this.raf = requestAnimationFrame(this.frame);
    } else {
      void this.win.hide().catch((e) => (this.error = "hide: " + String(e)));
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  // ---- native window information ------------------------------------------------------------------

  private async poll(): Promise<void> {
    if (this.stopped) return;
    try {
      this.applyState(await getDesktopState());
      this.error = this.error.startsWith("desktop:") ? "" : this.error;
    } catch (e) {
      this.error = "desktop: " + String(e);
    }
    const cfg = this.world.cfg;
    const idle = !this.visible && !this.suppressed;
    const ms = idle ? 1000 : this.suppressed ? 500 : this.world.tracker.anyMoving() ? 40 : cfg.profile.pollMs;
    window.setTimeout(() => void this.poll(), ms);
  }

  private applyState(st: DesktopState): void {
    const s = this.dpr;
    const ox = this.origin.x;
    const oy = this.origin.y;
    const mx2 = ox + this.cssW * s;
    const my2 = oy + this.cssH * s;
    const wins: LocalWindow[] = [];
    const bars: TaskbarRect[] = [];
    let fullscreen = false;
    for (const w of st.windows) {
      // The overlay ends at the Windows work-area edge. A bottom taskbar therefore starts
      // exactly at my2; keep its top edge as a collision surface without covering the bar.
      const outside = w.right <= ox || w.left >= mx2 || w.bottom <= oy || (w.is_taskbar ? w.top > my2 : w.top >= my2);
      if (outside) continue;
      const left = Math.max(w.left, ox);
      const right = Math.min(w.right, mx2);
      const top = Math.max(w.top, oy);
      const lw = { x: (left - ox) / s, y: (top - oy) / s, w: (right - left) / s, h: (w.bottom - w.top) / s };
      if (w.is_taskbar) {
        bars.push({ id: w.id, ...lw, y: Math.min(this.cssH, Math.max(0, (w.top - oy) / s)) });
        continue;
      }
      if (w.is_fullscreen && w.left <= ox + 2 && w.top <= oy + 2 && w.right >= mx2 - 2 && w.bottom >= my2 - 2) fullscreen = true;
      wins.push({ id: w.id, ...lw, z: w.z, maximized: w.maximized });
    }
    this.fsVotes = fullscreen ? Math.min(3, this.fsVotes + 1) : Math.max(0, this.fsVotes - 1);
    const suppressed = this.fsVotes >= 2;
    if (suppressed !== this.suppressed) {
      this.suppressed = suppressed;
      this.applySettings();
    }
    this.world.ingest(wins, bars, performance.now());
  }

  private async pollPower(): Promise<void> {
    try {
      const p = await getPowerStatus();
      const low = p.on_battery && p.percent < 50;
      if (low !== this.lowBattery) {
        this.lowBattery = low;
        this.applySettings();
      }
    } catch {
      /* power status is optional */
    }
  }

  // ---- frame loop ---------------------------------------------------------------------------------

  private frame = (t: number): void => {
    if (this.stopped || !this.visible) {
      this.raf = 0;
      return;
    }
    this.raf = requestAnimationFrame(this.frame);
    const cfg = this.world.cfg;
    const minGap = 1000 / cfg.profile.fps - 2;
    if (this.last && t - this.last < minGap) return;
    const dt = this.last ? (t - this.last) / 1000 : 0.016;
    this.last = t;
    this.frames++;
    if (!this.paused) {
      this.world.step(dt, t);
      this.ctl.update(Math.min(dt, 0.05), t);
    }
    const s = this.canvasScale;
    this.ctx.setTransform(s, 0, 0, s, 0, 0);
    const o = getSettings();
    this.renderer.draw(this.ctx, this.world, (c) => { drawObjects(c, this.ctl, o, this.renderer.sprites, this.world.time, this.hover); this.drawSnowMode(c, t); });
  };

  private emitDiagnostics(): void {
    if (!this.visible && !this.suppressed) return;
    const st = this.world.stats();
    const d: Diagnostics = {
      monitor: this.monitor,
      fps: Math.round(this.frames / 1.5),
      windows: st.windows,
      surfaces: st.surfaces,
      particles: st.particles,
      visible: this.visible,
      suppressed: this.suppressed,
      error: this.error,
    };
    this.frames = 0;
    void emit("snowfall://diagnostics", d).catch(() => {});
  }

  // ---- interactive objects ------------------------------------------------------------------------

  private async pollCursor(): Promise<void> {
    if (!this.visible || this.ctl.items.size === 0) {
      if (!this.ignoring) await this.setIgnore(true);
      this.hover = null;
      return;
    }
    try {
      const c = await cursorPosition();
      const x = (c.x - this.origin.x) / this.dpr;
      const y = (c.y - this.origin.y) / this.dpr;
      const hit = this.ctl.hit(x, y);
      this.hover = hit;
      const snowTarget = getSettings().snowMode && this.world.snowAt(x, y);
      const wantIgnore = !(hit || this.ctl.anyHeld() || snowTarget || !!this.snowHold);
      if (wantIgnore !== this.ignoring) await this.setIgnore(wantIgnore);
    } catch (e) {
      this.error = "cursor: " + String(e);
    }
  }

  private async setIgnore(v: boolean): Promise<void> {
    this.ignoring = v;
    try {
      await this.win.setIgnoreCursorEvents(v);
    } catch (e) {
      this.error = "click-through: " + String(e);
    }
  }

  private onDown = (e: PointerEvent): void => {
    if (getSettings().snowMode && this.world.snowAt(e.clientX, e.clientY)) {
      const volume = this.world.scoopSnow(e.clientX, e.clientY);
      if (volume > 0) { this.canvas.setPointerCapture(e.pointerId); this.snowHold = { x:e.clientX,y:e.clientY,volume,started:performance.now(),formed:false,lastX:e.clientX,lastY:e.clientY,lastT:performance.now(),vx:0,vy:0 }; return; }
    }
    const id = this.ctl.hit(e.clientX, e.clientY);
    if (!id) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.ctl.down(id, e.clientX, e.clientY);
  };
  private onMove = (e: PointerEvent): void => {
    if (this.snowHold) { const h=this.snowHold; const now=performance.now(); const dt=Math.max(0.008,(now-h.lastT)/1000); h.vx=(e.clientX-h.lastX)/dt; h.vy=(e.clientY-h.lastY)/dt; h.x=e.clientX; h.y=e.clientY; h.lastX=e.clientX; h.lastY=e.clientY; h.lastT=now; return; }
    if (this.ctl.anyHeld()) this.ctl.move(e.clientX, e.clientY);
  };
  private onUp = (e: PointerEvent): void => {
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    if (this.snowHold) { const h=this.snowHold; const formed=h.formed || performance.now()-h.started>=3000;
      if (formed && Math.hypot(h.vx,h.vy)>420) this.world.launchBall(h.x,h.y,h.vx*0.72,h.vy*0.72);
      else if (formed) { const ground=this.world.groundY(h.x); if (Math.abs(h.y-ground)<90) { if (this.snowmanStack && Math.abs(this.snowmanStack.x-h.x)<48 && this.snowmanStack.count<3) { this.snowmanStack.count++; this.snowmanStack.y=ground; } else this.snowmanStack={x:h.x,y:ground,count:1}; this.world.placeSnowball(h.x,ground,h.volume); } else this.world.placeSnowball(h.x,h.y,h.volume); }
      else this.world.placeSnowball(h.x,h.y,h.volume); this.snowHold=null; return; }
    this.ctl.up(e.clientX, e.clientY);
  };

  private drawSnowMode(ctx: CanvasRenderingContext2D, now: number): void {
    if (this.snowHold) { const h=this.snowHold; h.formed=h.formed || now-h.started>=3000;
      if (h.formed) { const r=Math.max(7,Math.min(15,Math.sqrt(h.volume)*0.7)); const g=ctx.createRadialGradient(h.x-4,h.y-5,1,h.x,h.y,r); g.addColorStop(0,"#fff"); g.addColorStop(1,"#b9d2e5"); ctx.fillStyle=g; ctx.beginPath(); ctx.arc(h.x,h.y,r,0,Math.PI*2); ctx.fill(); }
      else { ctx.strokeStyle="rgba(230,245,255,.9)"; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(h.x,h.y,12,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(1,(now-h.started)/3000)); ctx.stroke(); }
    }
    if (this.snowmanStack) { const {x,y,count}=this.snowmanStack; ctx.fillStyle="#edf7ff"; for(let i=0;i<count;i++){const r=13-i*2;ctx.beginPath();ctx.arc(x,y-r-i*21,r,0,Math.PI*2);ctx.fill();} if(count===3){ctx.fillStyle="#263747";ctx.beginPath();ctx.arc(x-4,y-68,1.5,0,Math.PI*2);ctx.arc(x+4,y-68,1.5,0,Math.PI*2);ctx.fill();} }
  }

  private onObjectClick(id: ObjectId): void {
    const s = getSettings();
    if (id === "snowman") patchSettings({ snowman: { stage: (s.snowman.stage % 3) + 1 } } as never);
    else if (id === "tree") patchSettings({ tree: { lights: !s.tree.lights } });
    else if (id === "lantern") patchSettings({ lantern: { lit: !s.lantern.lit } });
    else if (id === "fireplace") patchSettings({ fireplace: { lit: !s.fireplace.lit } });
  }
}
