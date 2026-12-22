import { emit, listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { Image as ImageIcon, LayoutGrid, Settings as Cog, Sparkles, Wind } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { getMonitors, refreshDisplays } from "./overlay/native";
import { patchSettings, getSettings } from "./settings/store";
import { useSettings } from "./settings/useSettings";
import Atmosphere from "./ui/pages/Atmosphere";
import Customisation from "./ui/pages/Customisation";
import Objects from "./ui/pages/Objects";
import Overview from "./ui/pages/Overview";
import Settings from "./ui/pages/Settings";

const PAGES = [
  { id: "overview", label: "Overview", icon: LayoutGrid, view: Overview },
  { id: "atmosphere", label: "Atmosphere", icon: Wind, view: Atmosphere },
  { id: "objects", label: "Interactive objects", icon: Sparkles, view: Objects },
  { id: "custom", label: "Customisation", icon: ImageIcon, view: Customisation },
  { id: "settings", label: "Settings", icon: Cog, view: Settings },
] as const;

function seasonEnvironment(month: number) {
  if (month === 11 || month <= 1) return "snow" as const;
  if (month <= 4) return "cherry" as const;
  if (month <= 7) return "meadow" as const;
  return "autumn" as const;
}

/** Main window: the control panel. The atmosphere itself is drawn by the overlay windows. */
export default function App() {
  const [s] = useSettings();
  const [page, setPage] = useState<(typeof PAGES)[number]["id"]>("overview");
  const navRef = useRef<HTMLElement>(null);
  const paused = useRef(false);

  useEffect(() => { document.documentElement.dataset.theme = s.theme; }, [s.theme]);

  // Startup: follow the seasons if asked, and make sure one overlay exists per display.
  useEffect(() => {
    if (getSettings().seasonalAuto) patchSettings({ environment: seasonEnvironment(new Date().getMonth()) });
    void invoke("app_ready").catch(() => {});
    void refreshDisplays().catch(() => {});
  }, []);

  // Keep overlays in step with connected displays.
  useEffect(() => {
    let signature = "";
    const check = async () => {
      try {
        const m = await getMonitors();
        const sig = m.map((d) => `${d.x},${d.y},${d.width},${d.height},${d.scale_factor}`).join("|");
        if (sig !== signature) {
          signature = sig;
          await refreshDisplays();
        }
      } catch { /* retry on the next tick */ }
    };
    const t = window.setInterval(() => void check(), 4000);
    return () => window.clearInterval(t);
  }, []);

  // Global shortcuts and tray actions arrive as events from the native side.
  useEffect(() => {
    const offs: (() => void)[] = [];
    let alive = true;
    const add = (p: Promise<() => void>) => p.then((f) => (alive ? offs.push(f) : f())).catch(() => {});
    add(listen("snowfall://shortcut-toggle-overlay", () => patchSettings({ active: !getSettings().active })));
    add(listen("snowfall://toggle-pause", () => {
      paused.current = !paused.current;
      void emit("snowfall://paused", paused.current);
    }));
    return () => { alive = false; offs.forEach((f) => f()); };
  }, []);

  const onNavKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(navRef.current?.querySelectorAll("button") ?? [])] as HTMLButtonElement[];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length];
    next?.focus();
  };

  const View = PAGES.find((p) => p.id === page)!.view;
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><Wind size={16} aria-hidden /> <span>Snowfall</span></div>
        <nav ref={navRef} aria-label="Sections" onKeyDown={onNavKey}>
          {PAGES.map((p) => (
            <button key={p.id} type="button" aria-current={page === p.id ? "page" : undefined} onClick={() => setPage(p.id)} title={p.label}>
              <p.icon size={16} aria-hidden /> <span>{p.label}</span>
            </button>
          ))}
        </nav>
        <div className="status"><i className={"dot" + (s.active ? " on" : "")} /> <span>{s.active ? "Atmosphere on" : "Atmosphere off"}</span></div>
      </aside>
      <main className="content"><View /></main>
    </div>
  );
}
