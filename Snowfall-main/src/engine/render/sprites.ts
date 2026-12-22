/** Small pre-rendered sprites so per-frame drawing is just drawImage. */
export class Sprites {
  private cache = new Map<string, HTMLCanvasElement>();

  private make(key: string, size: number, paint: (g: CanvasRenderingContext2D, s: number) => void): HTMLCanvasElement {
    let c = this.cache.get(key);
    if (!c) {
      c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d")!;
      paint(g, size);
      this.cache.set(key, c);
    }
    return c;
  }

  /** Soft round flake / droplet in the given colour. */
  soft(rgb: [number, number, number]): HTMLCanvasElement {
    return this.make("soft" + rgb.join(","), 32, (g, s) => {
      const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`);
      grad.addColorStop(0.45, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.75)`);
      grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    });
  }

  /** Additive glow in a CSS colour (e.g. "255,214,140"). */
  glow(rgb: string): HTMLCanvasElement {
    return this.make("glow" + rgb, 64, (g, s) => {
      const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, `rgba(${rgb},0.95)`);
      grad.addColorStop(0.25, `rgba(${rgb},0.45)`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    });
  }

  fog(): HTMLCanvasElement {
    return this.make("fog", 256, (g, s) => {
      const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, "rgba(225,233,240,1)");
      grad.addColorStop(0.55, "rgba(225,233,240,0.45)");
      grad.addColorStop(1, "rgba(225,233,240,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    });
  }
}
