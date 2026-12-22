import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { useSettings } from "../../settings/useSettings";
import type { ThemeId } from "../../settings/schema";
import { Button, Note, Page, Row, Section, Segmented, Toggle } from "../components";
import { GALLERY, paintWallpaper, wallpaperDataUrl, type GalleryItem } from "../wallpapers";
import { ObjectRow } from "./Objects";

function Tile({ item, onApply, busy }: { item: GalleryItem; onApply: () => void; busy: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    c.width = 320;
    c.height = 180;
    paintWallpaper(c, item);
  }, [item]);
  return (
    <div className="tile">
      <canvas ref={ref} role="img" aria-label={item.name + " preview"} />
      <div><span>{item.name}</span><Button kind="quiet" onClick={onApply} disabled={busy}>Apply</Button></div>
    </div>
  );
}

const fileToDataUrl = (f: File) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result));
  r.onerror = () => rej(r.error);
  r.readAsDataURL(f);
});

export default function Customisation() {
  const [s, patch] = useSettings();
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    setBad(false);
    try {
      await fn();
      setMsg(label);
    } catch (e) {
      setBad(true);
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const shown = GALLERY.filter((g) => s.wallpaperCollection === "all" || g.season === s.wallpaperCollection || g.season === "all");
  const gallery = s.wallpaperCollection === "imported" ? [] : shown;

  return (
    <Page title="Customisation" lead="Colour the app, change your wallpaper and place decorations on the desktop.">
      <Section title="Theme">
        <Row label="Seasonal theme" hint="Changes the accent colour of this app.">
          <Segmented<ThemeId> label="Theme" value={s.theme} onChange={(v) => patch({ theme: v })}
            options={[{ id: "winter", label: "Winter" }, { id: "autumn", label: "Autumn" }, { id: "spring", label: "Spring" }, { id: "summer", label: "Summer" }]} />
        </Row>
      </Section>

      <Section title="Wallpaper">
        <div className="tabs">
          <Segmented label="Collection" value={s.wallpaperCollection} onChange={(v) => patch({ wallpaperCollection: v })}
            options={[{ id: "all", label: "All" }, { id: "winter", label: "Winter" }, { id: "autumn", label: "Autumn" }, { id: "spring", label: "Spring" }, { id: "summer", label: "Summer" }, { id: "imported", label: "Imported" }]} />
        </div>
        {s.wallpaperCollection !== "imported" ? (
          <div className="gallery">
            {gallery.map((g) => (
              <Tile key={g.id} item={g} busy={busy} onApply={() => void run(g.name + " is now your wallpaper.", () => invoke("set_desktop_wallpaper", { dataUrl: wallpaperDataUrl(g) }))} />
            ))}
          </div>
        ) : (
          <Note>Images you import are copied into the app’s own folder. Pick one below to apply it.</Note>
        )}
        <Row label="Use your own image" hint="JPG, PNG or BMP up to 40 MB. The image is applied straight away.">
          <label className="btn">
            Choose image…
            <input type="file" accept="image/jpeg,image/png,image/bmp" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void run("Wallpaper applied.", async () => {
                const path = await invoke<string>("import_wallpaper", { dataUrl: await fileToDataUrl(f) });
                await invoke("set_wallpaper_from_path", { path });
              });
            }} />
          </label>
        </Row>
        <Row label="Previous wallpaper" hint="Go back to the wallpaper you had before Snowfall changed it.">
          <Button onClick={() => void run("Original wallpaper restored.", () => invoke("restore_original_wallpaper"))} disabled={busy}>Restore</Button>
        </Row>
        <Row label="Animated wallpaper" hint="Experimental. Plays an MP4, WebM or GIF behind your desktop icons.">
          <label className="btn">
            Choose file…
            <input type="file" accept="video/mp4,video/webm,image/gif" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void run("Animated wallpaper started.", async () => invoke("set_animated_wallpaper", { dataUrl: await fileToDataUrl(f) }));
            }} />
          </label>
          <Button kind="quiet" onClick={() => void run("Animated wallpaper stopped.", () => invoke("stop_animated_wallpaper"))} disabled={busy}>Stop</Button>
        </Row>
        {msg && <Note tone={bad ? "warn" : undefined}>{msg}</Note>}
      </Section>

      <Section title="Decorations">
        <ObjectRow id="tree" />
        {s.objects.tree.enabled && (
          <>
            <Row label="Tree lights"><Toggle label="Tree lights" checked={s.tree.lights} onChange={(v) => patch({ tree: { lights: v } })} /></Row>
            <Row label="Light colours"><Segmented label="Tree colours" value={s.tree.scheme} onChange={(v) => patch({ tree: { scheme: v } })} options={[{ id: "warm", label: "Warm" }, { id: "cool", label: "Cool" }, { id: "multi", label: "Multicolour" }]} /></Row>
          </>
        )}
        <ObjectRow id="snowman" />
        {s.objects.snowman.enabled && (
          <>
            <Row label="Hat"><Toggle label="Hat" checked={s.snowman.hat} onChange={(v) => patch({ snowman: { hat: v } })} /></Row>
            <Row label="Scarf"><Toggle label="Scarf" checked={s.snowman.scarf} onChange={(v) => patch({ snowman: { scarf: v } })} /></Row>
            <Row label="Carrot nose"><Toggle label="Nose" checked={s.snowman.nose} onChange={(v) => patch({ snowman: { nose: v } })} /></Row>
            <Row label="Buttons"><Toggle label="Buttons" checked={s.snowman.buttons} onChange={(v) => patch({ snowman: { buttons: v } })} /></Row>
          </>
        )}
        <ObjectRow id="lantern" />
        <ObjectRow id="jar" />
      </Section>
    </Page>
  );
}
