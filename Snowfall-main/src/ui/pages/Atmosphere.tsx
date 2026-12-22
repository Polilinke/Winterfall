import { useEffect, useState } from "react";
import { ENVIRONMENTS } from "../../engine/environments";
import { isPlaying, onSoundChange, profileForEnvironment, SOUND_PROFILES, setProfile, setVolume, start, stop } from "../../audio/soundscape";
import { useSettings } from "../../settings/useSettings";
import { Button, Note, Page, Row, Section, Segmented, Select, Slider, Swatches, Toggle } from "../components";

const pct = (v: number) => v + "%";

export default function Atmosphere() {
  const [s, patch] = useSettings();
  const env = s.environment;
  const [playing, setPlaying] = useState(isPlaying());
  const [soundError, setSoundError] = useState("");
  useEffect(() => onSoundChange(() => setPlaying(isPlaying())), []);

  const profile = s.sound.followsEnvironment ? profileForEnvironment(env) : s.sound.profile;
  useEffect(() => { setProfile(profile); }, [profile]);
  useEffect(() => { setVolume(s.sound.volume); }, [s.sound.volume]);

  const togglePlay = async () => {
    setSoundError("");
    try {
      if (isPlaying()) await stop();
      else await start(profile, s.sound.volume);
    } catch (e) {
      setSoundError("Audio could not start: " + String(e));
    }
  };

  return (
    <Page title="Atmosphere" lead="Choose an environment and tune how it moves. Every control here changes the live overlay.">
      <div className="envlist" role="radiogroup" aria-label="Environment">
        {ENVIRONMENTS.map((e) => (
          <button key={e.id} type="button" role="radio" aria-checked={env === e.id} className="env" onClick={() => patch({ environment: e.id })}>
            <b>{e.label}</b>
            <span>{e.blurb}</span>
          </button>
        ))}
      </div>

      <Section title="Motion">
        <Row label="Intensity"><Slider label="Intensity" value={s.intensity} min={0} max={100} onChange={(v) => patch({ intensity: v })} format={pct} /></Row>
        <Row label="Fall speed"><Slider label="Fall speed" value={s.speed} min={30} max={250} onChange={(v) => patch({ speed: v })} format={pct} /></Row>
        <Row label="Particle size"><Slider label="Particle size" value={s.size} min={40} max={220} onChange={(v) => patch({ size: v })} format={pct} /></Row>
        <Row label="Wind" hint="Negative blows left, positive blows right."><Slider label="Wind" value={s.wind} min={-100} max={100} onChange={(v) => patch({ wind: v })} /></Row>
        <Row label="Turbulence"><Slider label="Turbulence" value={s.turbulence} min={0} max={100} onChange={(v) => patch({ turbulence: v })} format={pct} /></Row>
        <Row label="Gravity"><Slider label="Gravity" value={s.gravity} min={30} max={200} onChange={(v) => patch({ gravity: v })} format={pct} /></Row>
        <Row label="Opacity"><Slider label="Opacity" value={s.opacity} min={20} max={100} onChange={(v) => patch({ opacity: v })} format={pct} /></Row>
        {env === "snow" && (
          <Row label="Snow colour">
            <Swatches label="Snow colour" value={s.colour} colours={["#eaf6ff", "#ffffff", "#d9e8f5", "#f4e9d8"]} onChange={(v) => patch({ colour: v })} />
          </Row>
        )}
      </Section>

      {env === "snow" && (
        <Section title="Snow accumulation">
          <Row label="Settle on windows and taskbar" hint="Snow builds up along window tops and the taskbar's upper edge."><Toggle label="Accumulate snow" checked={s.accumulate} onChange={(v) => patch({ accumulate: v })} /></Row>
          <Row label="Maximum depth"><Slider label="Maximum depth" value={s.maxDepth} min={4} max={40} onChange={(v) => patch({ maxDepth: v })} format={(v) => v + " px"} /></Row>
          <Row label="Build-up speed"><Slider label="Build-up speed" value={s.accumulationRate} min={25} max={300} onChange={(v) => patch({ accumulationRate: v })} format={pct} /></Row>
          <Row label="Window shake sensitivity" hint="How easily moving or shaking a window knocks snow off."><Slider label="Shake sensitivity" value={s.shakeSensitivity} min={20} max={200} onChange={(v) => patch({ shakeSensitivity: v })} format={pct} /></Row>
          <Row label="Melting" hint="Snow thaws slowly. A lit fireplace melts nearby snow faster."><Toggle label="Melting" checked={s.melting} onChange={(v) => patch({ melting: v })} /></Row>
          {s.melting && <Row label="Melting speed"><Slider label="Melting speed" value={s.meltRate} min={2} max={100} onChange={(v) => patch({ meltRate: v })} /></Row>}
        </Section>
      )}

      {(env === "rain" || env === "storm") && (
        <Section title="Rain">
          <Row label="Streaks on windows" hint="Drops run down window glass, pausing and sliding."><Toggle label="Window streaks" checked={s.glassStreaks} onChange={(v) => patch({ glassStreaks: v })} /></Row>
          <Row label="Puddles on the taskbar" hint="Water gathers along the taskbar with ripples, then evaporates."><Toggle label="Puddles" checked={s.puddles} onChange={(v) => patch({ puddles: v })} /></Row>
          <Row label="Maximum puddle depth"><Slider label="Puddle depth" value={s.maxDepth} min={4} max={40} onChange={(v) => patch({ maxDepth: v })} format={(v) => Math.max(2, Math.round(v * 0.3)) + " px"} /></Row>
          <Row label="Evaporation"><Slider label="Evaporation" value={s.evaporation} min={2} max={100} onChange={(v) => patch({ evaporation: v })} /></Row>
        </Section>
      )}

      {env === "autumn" && (
        <Section title="Autumn">
          <Row label="Leaf litter" hint="Leaves pile up along the taskbar in layers."><Toggle label="Leaf litter" checked={s.leafLitter} onChange={(v) => patch({ leafLitter: v })} /></Row>
          <Row label="Maximum pile height"><Slider label="Pile height" value={s.maxDepth} min={4} max={40} onChange={(v) => patch({ maxDepth: v })} format={(v) => Math.round(v * 0.8) + " px"} /></Row>
        </Section>
      )}

      <Section title="Frost">
        <Row label="Frost on windows" hint={env === "snow" || env === "mist" ? "Frost grows along window edges and wipes off when a window moves." : "Frost only grows in snow and mist."}><Toggle label="Frost" checked={s.frost} onChange={(v) => patch({ frost: v })} /></Row>
        {s.frost && <Row label="Frost intensity"><Slider label="Frost intensity" value={s.frostIntensity} min={5} max={100} onChange={(v) => patch({ frostIntensity: v })} format={pct} /></Row>}
      </Section>

      <Section title="Lighting">
        <Row label="Fairy lights" hint="Strings of lights along the visible top edge of each window."><Toggle label="Fairy lights" checked={s.fairyLights} onChange={(v) => patch({ fairyLights: v })} /></Row>
        {s.fairyLights && (
          <>
            <Row label="Colour"><Segmented label="Light colour" value={s.lightsPalette} onChange={(v) => patch({ lightsPalette: v })} options={[{ id: "warm", label: "Warm" }, { id: "cool", label: "Cool" }, { id: "multi", label: "Multicolour" }]} /></Row>
            <Row label="Brightness"><Slider label="Brightness" value={s.lightsBrightness} min={20} max={100} onChange={(v) => patch({ lightsBrightness: v })} format={pct} /></Row>
          </>
        )}
        <Note>The fireplace has its own switch under Interactive Objects.</Note>
      </Section>

      <Section title="Sound">
        <Row label="Ambient sound" hint="Generated on your device. It keeps playing while this window is closed to the tray.">
          <Button onClick={() => void togglePlay()}>{playing ? "Stop" : "Play"}</Button>
        </Row>
        <Row label="Match the environment"><Toggle label="Match environment" checked={s.sound.followsEnvironment} onChange={(v) => patch({ sound: { followsEnvironment: v } })} /></Row>
        {!s.sound.followsEnvironment && (
          <Row label="Sound" id="sound-profile">
            <Select id="sound-profile" label="Sound" value={s.sound.profile} options={Object.entries(SOUND_PROFILES).map(([id, p]) => ({ id, label: p.label }))} onChange={(v) => patch({ sound: { profile: v } })} />
          </Row>
        )}
        <Row label="Volume"><Slider label="Volume" value={s.sound.volume} min={0} max={100} onChange={(v) => patch({ sound: { volume: v } })} format={pct} /></Row>
        {soundError && <Note tone="warn">{soundError}</Note>}
      </Section>
    </Page>
  );
}
