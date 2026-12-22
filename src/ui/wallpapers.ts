import type { ThemeId } from "../settings/schema";

export interface GalleryItem {
  id: string;
  name: string;
  season: ThemeId | "all";
  top: string;
  bottom: string;
  accent: string;
}

export const GALLERY: GalleryItem[] = [
  { id: "winter-stillness", name: "Winter stillness", season: "winter", top: "#10263d", bottom: "#b8d0dc", accent: "#e8f2f8" },
  { id: "northern-lights", name: "Northern lights", season: "winter", top: "#092d3a", bottom: "#6c6ba6", accent: "#7fe3b5" },
  { id: "amber-forest", name: "Amber forest", season: "autumn", top: "#4b2530", bottom: "#e0a56c", accent: "#f3c987" },
  { id: "harvest-dusk", name: "Harvest dusk", season: "autumn", top: "#2c2233", bottom: "#c9784a", accent: "#f0b27a" },
  { id: "cherry-dusk", name: "Cherry dusk", season: "spring", top: "#43334e", bottom: "#e6a9b8", accent: "#fbd5df" },
  { id: "new-leaf", name: "New leaf", season: "spring", top: "#274a3b", bottom: "#b9d8a3", accent: "#e4f2c9" },
  { id: "meadow-glow", name: "Meadow glow", season: "summer", top: "#244b48", bottom: "#e6c77e", accent: "#fff0b8" },
  { id: "long-evening", name: "Long evening", season: "summer", top: "#1f3c63", bottom: "#f0a679", accent: "#ffd7a8" },
  { id: "midnight-blue", name: "Midnight blue", season: "all", top: "#080d25", bottom: "#435b86", accent: "#a9bde3" },
];

/** Paint a gallery wallpaper procedurally (no bundled images, so nothing to license or download). */
export function paintWallpaper(canvas: HTMLCanvasElement, item: GalleryItem): void {
  const w = canvas.width;
  const h = canvas.height;
  const g = canvas.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, item.top);
  sky.addColorStop(1, item.bottom);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  // Deterministic stars / light specks.
  let seed = item.id.length * 7919;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = item.accent;
  for (let i = 0; i < 70; i++) {
    g.globalAlpha = 0.15 + rnd() * 0.5;
    g.beginPath();
    g.arc(rnd() * w, rnd() * h * 0.6, 0.5 + rnd() * (w / 900), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 0.9;
  g.beginPath();
  g.fillStyle = item.accent;
  g.arc(w * 0.74, h * 0.26, h * 0.07, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  // Layered ridges.
  const layers = [0.62, 0.72, 0.84];
  layers.forEach((base, li) => {
    g.fillStyle = `rgba(8,14,22,${0.22 + li * 0.2})`;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 40) {
      const y = h * base + Math.sin(x / w * (5 + li * 2) + li * 2) * h * 0.04 + Math.sin(x / w * 17 + li) * h * 0.012;
      g.lineTo(x, y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  });
}

export function wallpaperDataUrl(item: GalleryItem): string {
  const c = document.createElement("canvas");
  c.width = 1920;
  c.height = 1080;
  paintWallpaper(c, item);
  return c.toDataURL("image/png");
}
