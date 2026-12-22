import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { Diagnostics } from "../overlay/OverlayEngine";

/** Latest report from each overlay window, keyed by display index. */
export function useDiagnostics(): Record<number, Diagnostics & { at: number }> {
  const [d, setD] = useState<Record<number, Diagnostics & { at: number }>>({});
  useEffect(() => {
    let off: (() => void) | undefined;
    let alive = true;
    void listen<Diagnostics>("snowfall://diagnostics", (e) => {
      setD((prev) => ({ ...prev, [e.payload.monitor]: { ...e.payload, at: Date.now() } }));
    }).then((f) => (alive ? (off = f) : f())).catch(() => {});
    const prune = window.setInterval(() => setD((prev) => {
      const next: typeof prev = {};
      for (const [k, v] of Object.entries(prev)) if (Date.now() - v.at < 6000) next[Number(k)] = v;
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    }), 3000);
    return () => { alive = false; off?.(); window.clearInterval(prune); };
  }, []);
  return d;
}
