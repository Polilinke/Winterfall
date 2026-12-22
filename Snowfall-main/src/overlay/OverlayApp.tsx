import { useEffect, useRef } from "react";
import { startSettingsSync } from "../settings/store";
import { OverlayEngine } from "./OverlayEngine";

/** Thin React shell: all work happens in OverlayEngine so the overlay never re-renders. */
export default function OverlayApp() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const monitor = Number(new URLSearchParams(window.location.search).get("monitor") ?? "0") || 0;
    const stopSync = startSettingsSync();
    const engine = new OverlayEngine(ref.current!, monitor);
    engine.start();
    return () => {
      engine.stop();
      stopSync();
    };
  }, []);
  return <canvas ref={ref} className="overlay-canvas" />;
}
