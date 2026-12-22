import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { ENVIRONMENTS } from "../../engine/environments";
import { PreviewEngine } from "../../overlay/PreviewEngine";
import { useSettings } from "../../settings/useSettings";
import { Page, Row, Section, Select, Slider, Toggle } from "../components";
import { useDiagnostics } from "../useDiagnostics";

interface Metrics { cpu_percent: number; memory_percent: number }

export default function Overview() {
  const [s, patch] = useSettings();
  const canvas = useRef<HTMLCanvasElement>(null);
  const diag = useDiagnostics();
  const [metrics, setMetrics] = useState<Metrics | null>(null);

  useEffect(() => {
    const p = new PreviewEngine(canvas.current!);
    p.start();
    return () => p.stop();
  }, []);

  useEffect(() => {
    let alive = true;
    const read = () => invoke<Metrics>("get_system_metrics").then((m) => alive && setMetrics(m)).catch(() => alive && setMetrics(null));
    read();
    const t = window.setInterval(read, 3000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);

  const reports = Object.values(diag).sort((a, b) => a.monitor - b.monitor);
  const problems = reports.filter((r) => r.error);

  return (
    <Page title="Overview" lead="Snow, rain and other weather drawn over your desktop. It sits above your windows and never blocks clicks.">
      <canvas ref={canvas} className="preview" role="img" aria-label="Live preview of the current atmosphere" />
      <Section title="Snow interaction">
        <Row label="Snow Mode" hint="Interact only with accumulated snow. Hold for 3 seconds to form a snowball; drag and release to place or throw it.">
          <Toggle checked={s.snowMode} onChange={(v) => patch({ snowMode: v })} label="Snow Mode on" />
        </Row>
      </Section>
      <Section title="Atmosphere">
        <Row label="Atmosphere" hint="Turn the overlay on or off. Ctrl+Alt+W does the same from anywhere.">
          <Toggle checked={s.active} onChange={(v) => patch({ active: v })} label="Atmosphere on" />
        </Row>
        <Row label="Environment" id="ov-env">
          <Select id="ov-env" label="Environment" value={s.environment} options={ENVIRONMENTS.map((e) => ({ id: e.id, label: e.label }))} onChange={(v) => patch({ environment: v })} />
        </Row>
        <Row label="Intensity">
          <Slider label="Intensity" value={s.intensity} min={0} max={100} onChange={(v) => patch({ intensity: v })} format={(v) => v + "%"} />
        </Row>
      </Section>
      <Section title="Status">
        {reports.length === 0 && <p className="note">{s.active ? "Waiting for the overlay to report in…" : "The atmosphere is off."}</p>}
        {reports.map((r) => (
          <div className="statline" key={r.monitor}>
            <b>Display {r.monitor + 1}</b>
            <span>
              {r.suppressed ? "Paused for a full-screen app" : r.visible ? `${r.fps} fps · ${r.windows} windows · ${r.particles} particles` : "Hidden"}
            </span>
          </div>
        ))}
        {problems.map((r) => <p className="note warn" key={r.monitor}>Display {r.monitor + 1}: {r.error}</p>)}
        {metrics && (
          <div className="statline">
            <b>System</b>
            <span>CPU {Math.round(metrics.cpu_percent)}% · memory {metrics.memory_percent}%</span>
          </div>
        )}
        <div className="statline"><b>Shortcuts</b><span>Ctrl+Alt+W on/off · Ctrl+Alt+P pause</span></div>
      </Section>
    </Page>
  );
}
