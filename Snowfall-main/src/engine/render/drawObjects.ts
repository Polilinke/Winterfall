import { hash01 } from "../math";
import { OBJECT_META, type Item, type ObjectController } from "../objects";
import type { Settings } from "../../settings/schema";
import type { Sprites } from "./sprites";

type Opts = Pick<Settings, "snowman" | "tree" | "lantern" | "fireplace">;

const TREE_COLOURS: Record<string, string[]> = {
  warm: ["255,214,140", "255,190,110"],
  cool: ["170,214,255", "205,230,255"],
  multi: ["255,120,110", "255,214,120", "130,220,150", "130,185,255"],
};

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke?: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function snowBody(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(1, "#c3dbea");
  circle(ctx, x, y, r, g as unknown as string, "rgba(255,255,255,0.7)");
}

function drawSnowman(ctx: CanvasRenderingContext2D, it: Item, o: Opts): void {
  const { x, y } = it;
  const base = y + it.h / 2;
  const st = o.snowman.stage;
  snowBody(ctx, x, base - 18, 18);
  let topY = base - 18;
  if (st >= 2) { topY = base - 48; snowBody(ctx, x, topY, 13); }
  if (st >= 3) {
    topY = base - 70;
    snowBody(ctx, x, topY, 9.5);
    circle(ctx, x - 3.5, topY - 2, 1.2, "#1b2a36");
    circle(ctx, x + 3.5, topY - 2, 1.2, "#1b2a36");
    if (o.snowman.nose) {
      ctx.fillStyle = "#e8742a";
      ctx.beginPath();
      ctx.moveTo(x, topY + 1);
      ctx.lineTo(x + 9, topY + 3);
      ctx.lineTo(x, topY + 4);
      ctx.fill();
    }
    if (o.snowman.hat) {
      ctx.fillStyle = "#222c36";
      ctx.fillRect(x - 11, topY - 9, 22, 3);
      ctx.fillRect(x - 6.5, topY - 22, 13, 14);
      ctx.fillStyle = "#b1433a";
      ctx.fillRect(x - 6.5, topY - 12, 13, 3);
    }
  }
  if (st >= 2 && o.snowman.scarf) {
    ctx.fillStyle = "#b1433a";
    const sy = st >= 3 ? base - 60 : base - 58;
    ctx.fillRect(x - 10, sy, 20, 4);
    ctx.fillRect(x + 4, sy, 4, 12);
  }
  if (o.snowman.buttons) {
    for (let i = 0; i < (st >= 2 ? 3 : 2); i++) circle(ctx, x, base - (st >= 2 ? 52 : 22) + i * 7, 1.6, "#1b2a36");
  }
}

function drawTree(ctx: CanvasRenderingContext2D, it: Item, o: Opts, sprites: Sprites, t: number): void {
  const { x, y } = it;
  const base = y + it.h / 2;
  ctx.fillStyle = "#6e4a2c";
  ctx.fillRect(x - 5, base - 12, 10, 12);
  const tiers = [
    { w: 58, y: base - 12, c: "#24634f" },
    { w: 46, y: base - 36, c: "#2b7459" },
    { w: 34, y: base - 58, c: "#348567" },
  ];
  for (const tier of tiers) {
    ctx.fillStyle = tier.c;
    ctx.beginPath();
    ctx.moveTo(x - tier.w / 2, tier.y);
    ctx.lineTo(x + tier.w / 2, tier.y);
    ctx.lineTo(x, tier.y - 34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.beginPath();
  ctx.moveTo(x - 6, base - 86);
  ctx.lineTo(x + 6, base - 86);
  ctx.lineTo(x, base - 96);
  ctx.fill();
  const cols = TREE_COLOURS[o.tree.scheme];
  const lights: [number, number][] = [[-14, -18], [10, -22], [-4, -40], [16, -44], [-12, -60], [6, -70], [0, -84]];
  lights.forEach(([dx, dy], i) => {
    const col = cols[i % cols.length];
    if (!o.tree.lights) { circle(ctx, x + dx, base + dy, 1.8, "rgba(120,140,150,0.8)"); return; }
    const tw = 0.65 + 0.35 * Math.sin(t * (1.5 + hash01(i) * 2) + i * 2.1);
    circle(ctx, x + dx, base + dy, 1.8, `rgba(${col},1)`);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = tw;
    ctx.drawImage(sprites.glow(col), x + dx - 10, base + dy - 10, 20, 20);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  });
  if (o.tree.lights) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.6 + 0.2 * Math.sin(t * 1.3);
    ctx.drawImage(sprites.glow("255,230,170"), x - 16, base - 112, 32, 32);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
}

function drawGlobe(ctx: CanvasRenderingContext2D, it: Item): void {
  const { x, y } = it;
  const cy = y - 8;
  ctx.fillStyle = "#4a3a30";
  ctx.beginPath();
  ctx.roundRect(x - 20, y + 14, 40, 14, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(190,225,245,0.16)";
  circle(ctx, x, cy, 24, "rgba(190,225,245,0.16)", "rgba(220,240,255,0.7)");
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  for (let i = 0; i < it.flakes.length; i += 4) {
    ctx.moveTo(x + it.flakes[i] + 1.1, cy + it.flakes[i + 1]);
    ctx.arc(x + it.flakes[i], cy + it.flakes[i + 1], 1.1, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, cy, 18, Math.PI * 1.1, Math.PI * 1.4);
  ctx.stroke();
}

function drawFireplace(ctx: CanvasRenderingContext2D, it: Item, o: Opts, sprites: Sprites, t: number): void {
  const { x, y } = it;
  const base = y + it.h / 2;
  ctx.fillStyle = "#59463b";
  ctx.beginPath();
  ctx.roundRect(x - 36, base - 56, 72, 56, 4);
  ctx.fill();
  ctx.fillStyle = "#2a2220";
  ctx.beginPath();
  ctx.roundRect(x - 24, base - 40, 48, 40, [14, 14, 0, 0]);
  ctx.fill();
  ctx.fillStyle = "#7a6657";
  ctx.fillRect(x - 40, base - 60, 80, 6);
  if (!o.fireplace.lit) return;
  const flick = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.5 * flick;
  ctx.drawImage(sprites.glow("255,150,70"), x - 140, base - 160, 280, 280);
  ctx.globalAlpha = 1;
  const flames = [{ dx: -10, h: 22, c: "255,130,40" }, { dx: 0, h: 30, c: "255,170,60" }, { dx: 10, h: 20, c: "255,110,30" }];
  for (const f of flames) {
    const h = f.h * (0.75 + 0.25 * Math.sin(t * 8 + f.dx));
    const sway = Math.sin(t * 6 + f.dx * 0.4) * 3;
    ctx.fillStyle = `rgba(${f.c},0.85)`;
    ctx.beginPath();
    ctx.moveTo(x + f.dx - 6, base - 3);
    ctx.quadraticCurveTo(x + f.dx - 5 + sway, base - h * 0.6, x + f.dx + sway, base - h - 4);
    ctx.quadraticCurveTo(x + f.dx + 5 + sway, base - h * 0.6, x + f.dx + 6, base - 3);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
}

function drawLantern(ctx: CanvasRenderingContext2D, it: Item, o: Opts, sprites: Sprites, t: number): void {
  const { x, y } = it;
  ctx.strokeStyle = "#2a3139";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y - 26);
  ctx.lineTo(x, y - 18);
  ctx.stroke();
  ctx.fillStyle = "#2a3139";
  ctx.fillRect(x - 10, y - 18, 20, 4);
  ctx.fillRect(x - 9, y + 14, 18, 4);
  ctx.fillStyle = o.lantern.lit ? "rgba(255,222,150,0.9)" : "rgba(120,130,140,0.6)";
  ctx.beginPath();
  ctx.roundRect(x - 8, y - 14, 16, 28, 4);
  ctx.fill();
  if (o.lantern.lit) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.6 + 0.15 * Math.sin(t * 4);
    ctx.drawImage(sprites.glow("255,200,110"), x - 40, y - 42, 80, 80);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
}

function drawJar(ctx: CanvasRenderingContext2D, it: Item, sprites: Sprites, t: number): void {
  const { x, y } = it;
  ctx.fillStyle = "rgba(190,225,245,0.18)";
  ctx.strokeStyle = "rgba(220,240,255,0.6)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - 12, y - 14, 24, 30, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#6e5a46";
  ctx.fillRect(x - 11, y - 18, 22, 5);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 7; i++) {
    const a = t * (0.4 + i * 0.07) + i * 1.9;
    const inside = i < 3;
    const fx = x + Math.cos(a) * (inside ? 6 : 38 + i * 4);
    const fy = y + (inside ? 2 : -10) + Math.sin(a * 1.3) * (inside ? 8 : 24);
    ctx.globalAlpha = 0.4 + 0.6 * Math.max(0, Math.sin(t * 1.7 + i * 2));
    ctx.drawImage(sprites.glow("214,255,140"), fx - 7, fy - 7, 14, 14);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

function drawPlough(ctx: CanvasRenderingContext2D, it: Item): void {
  const { x, y } = it;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(it.dir, 1);
  ctx.fillStyle = "#e0a83a";
  ctx.beginPath();
  ctx.roundRect(-26, -14, 44, 20, [6, 10, 3, 3]);
  ctx.fill();
  ctx.fillStyle = "#9ed4e8";
  ctx.fillRect(-4, -11, 14, 8);
  ctx.fillStyle = "#34495a";
  ctx.fillRect(-30, 6, 52, 6);
  circle(ctx, -16, 14, 7, "#18242e", "#8ea5b4");
  circle(ctx, 12, 14, 7, "#18242e", "#8ea5b4");
  ctx.fillStyle = "#cfe5f0";
  ctx.beginPath();
  ctx.moveTo(20, -6);
  ctx.lineTo(40, -2);
  ctx.lineTo(40, 18);
  ctx.lineTo(18, 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.stroke();
  ctx.restore();
}

function drawSnowball(ctx: CanvasRenderingContext2D, it: Item, ctl: ObjectController): void {
  const { x, y } = it;
  ctx.fillStyle = "#dcecf5";
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 23, 11, 0, Math.PI, 0);
  ctx.fill();
  const b = ctl.ballPos(it);
  if (it.aiming) {
    ctx.strokeStyle = "rgba(220,240,255,0.5)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(it.aimX, it.aimY);
    ctx.stroke();
    ctx.setLineDash([]);
    // Predicted trajectory
    let px = b.x;
    let py = b.y;
    let vx = (b.x - it.aimX) * 7;
    let vy = (b.y - it.aimY) * 7;
    ctx.fillStyle = "rgba(235,246,255,0.6)";
    for (let i = 0; i < 16; i++) {
      vy += 1100 * 0.05;
      px += vx * 0.05;
      py += vy * 0.05;
      circle(ctx, px, py, 2.2 - i * 0.08, "rgba(235,246,255,0.6)");
    }
    snowBody(ctx, it.aimX, it.aimY, 7);
  } else {
    snowBody(ctx, b.x, b.y, 7);
  }
}

function drawScraper(ctx: CanvasRenderingContext2D, it: Item): void {
  const { x, y } = it;
  ctx.fillStyle = "#274c63";
  ctx.beginPath();
  ctx.roundRect(x - 26, y - 4, 30, 12, 3);
  ctx.fill();
  ctx.fillStyle = "#9fc9de";
  ctx.beginPath();
  ctx.roundRect(x + 2, y - 9, 24, 18, 3);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.stroke();
}

export function drawObjects(
  ctx: CanvasRenderingContext2D,
  ctl: ObjectController,
  o: Opts,
  sprites: Sprites,
  t: number,
  hover: string | null,
): void {
  for (const it of ctl.items.values()) {
    if (hover === it.id || it.grabbed) {
      ctx.strokeStyle = "rgba(190,215,235,0.35)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      const m = OBJECT_META[it.id];
      ctx.strokeRect(it.x - m.w / 2 - 3, it.y - m.h / 2 - 3, m.w + 6, m.h + 6);
      ctx.setLineDash([]);
    }
    switch (it.id) {
      case "snowman": drawSnowman(ctx, it, o); break;
      case "tree": drawTree(ctx, it, o, sprites, t); break;
      case "globe": drawGlobe(ctx, it); break;
      case "fireplace": drawFireplace(ctx, it, o, sprites, t); break;
      case "lantern": drawLantern(ctx, it, o, sprites, t); break;
      case "jar": drawJar(ctx, it, sprites, t); break;
      case "plough": drawPlough(ctx, it); break;
      case "snowball": drawSnowball(ctx, it, ctl); break;
      case "scraper": drawScraper(ctx, it); break;
    }
  }
}
