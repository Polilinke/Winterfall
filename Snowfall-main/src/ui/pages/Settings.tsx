import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useState } from "react";
import { PROFILES } from "../../engine/profiles";
import { refreshDisplays } from "../../overlay/native";
import { resetSettings } from "../../settings/store";
import type { ProfileId } from "../../engine/types";
import { useSettings } from "../../settings/useSettings";
import { Button, Note, Page, Row, Section, Segmented, Toggle } from "../components";
import { useMonitors } from "./Objects";

const RELEASES = "https://github.com/Polilinke/Snowfall/releases/latest";

export default function Settings() {
  const [s, patch] = useSettings();
  const monitors = useMonitors();
  const [version, setVersion] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [startupMsg, setStartupMsg] = useState("");
  const [update, setUpdate] = useState("");
  useEffect(() => { getVersion().then(setVersion).catch(() => setVersion("")); }, []);

  const setStartup = async (v: boolean) => {
    setStartupMsg("");
    try {
      const actual = await invoke<boolean>("set_startup_enabled", { enabled: v });
      patch({ launchAtStartup: actual });
    } catch (e) {
      setStartupMsg("Could not change startup setting: " + String(e));
    }
  };

  const checkUpdates = async () => {
    setUpdate("Checking…");
    try {
      const r = await fetch("https://api.github.com/repos/Polilinke/Snowfall/releases/latest");
      if (!r.ok) throw new Error("GitHub answered " + r.status);
      const tag = String((await r.json()).tag_name ?? "").replace(/^v/, "");
      setUpdate(tag && tag !== version ? `Version ${tag} is available.` : "You have the latest version.");
    } catch (e) {
      setUpdate("Could not check for updates: " + String(e));
    }
  };

  return (
    <Page title="Settings">
      <Section title="Performance">
        <Row label="Quality" hint="Balanced suits most laptops. Low uses fewer particles and a lower frame rate.">
          <Segmented<ProfileId> label="Quality" value={s.profile} onChange={(v) => patch({ profile: v })}
            options={[{ id: "low", label: "Low" }, { id: "balanced", label: "Balanced" }, { id: "high", label: "High" }]} />
        </Row>
        <Note>{s.profile === "low" ? "24 fps" : s.profile === "balanced" ? "40 fps" : "60 fps"} · up to {PROFILES[s.profile].maxParticles} particles per display.</Note>
        <Row label="Save power on battery" hint="Switches to Low quality while the laptop runs on battery below 50%.">
          <Toggle label="Save power on battery" checked={s.batterySaver} onChange={(v) => patch({ batterySaver: v })} />
        </Row>
      </Section>

      <Section title="Startup">
        <Row label="Launch when Windows starts" hint="The atmosphere starts automatically; this window stays in the tray.">
          <Toggle label="Launch at startup" checked={s.launchAtStartup} onChange={(v) => void setStartup(v)} />
        </Row>
        {startupMsg && <Note tone="warn">{startupMsg}</Note>}
        <Row label="Follow the seasons" hint="Pick an environment from the month on startup: snow in winter, blossom in spring, meadow in summer, leaves in autumn (northern hemisphere).">
          <Toggle label="Follow the seasons" checked={s.seasonalAuto} onChange={(v) => patch({ seasonalAuto: v })} />
        </Row>
      </Section>

      <Section title="Displays">
        {monitors.length === 0 && <Note>No displays reported.</Note>}
        {monitors.map((m) => (
          <Row key={m.index} label={`Display ${m.index + 1}`} hint={`${m.width} × ${m.height}${m.name ? " · " + m.name : ""}`}>
            <Toggle label={`Atmosphere on display ${m.index + 1}`} checked={s.monitors[m.index] ?? true} onChange={(v) => patch({ monitors: { [m.index]: v } })} />
          </Row>
        ))}
        <Row label="Rescan displays" hint="Overlays follow when displays are connected or removed. Use this if one looks wrong.">
          <Button onClick={() => void refreshDisplays().catch(() => {})}>Rescan</Button>
        </Row>
      </Section>

      <Section title="Reset">
        <Row label="Reset all settings" hint="Restores defaults and puts every object back in its starting place.">
          {confirm ? (
            <>
              <Button kind="danger" onClick={() => { resetSettings(); setConfirm(false); }}>Yes, reset</Button>
              <Button kind="quiet" onClick={() => setConfirm(false)}>Cancel</Button>
            </>
          ) : <Button onClick={() => setConfirm(true)}>Reset…</Button>}
        </Row>
      </Section>

      <Section title="About">
        <Row label="Snowfall" hint={version ? "Version " + version : undefined}>
          <Button onClick={() => void checkUpdates()}>Check for updates</Button>
        </Row>
        {update && (
          <Row label={update}>
            <Button kind="quiet" onClick={() => void openUrl(RELEASES).catch(() => {})}>Open releases page</Button>
          </Row>
        )}
        <Note>Closing this window keeps Snowfall running in the system tray. Quit from the tray menu.</Note>
      </Section>
    </Page>
  );
}
