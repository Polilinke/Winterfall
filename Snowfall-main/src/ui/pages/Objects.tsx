import { useEffect, useState } from "react";
import { OBJECT_META } from "../../engine/objects";
import { getMonitors, type MonitorInfo } from "../../overlay/native";
import type { ObjectId } from "../../settings/schema";
import { useSettings } from "../../settings/useSettings";
import { Button, Page, Row, Section, Select, Toggle } from "../components";

export const TOYS: ObjectId[] = ["plough", "snowball", "globe", "fireplace", "scraper"];

export function useMonitors(): MonitorInfo[] {
  const [m, setM] = useState<MonitorInfo[]>([]);
  useEffect(() => { getMonitors().then(setM).catch(() => setM([])); }, []);
  return m;
}

/** Enable switch, display picker and reset-position button for one object. Shared with Customisation. */
export function ObjectRow({ id, hint }: { id: ObjectId; hint?: string }) {
  const [s, patch] = useSettings();
  const monitors = useMonitors();
  const st = s.objects[id];
  const meta = OBJECT_META[id];
  return (
    <Row label={meta.label} hint={hint ?? meta.hint}>
      {st.enabled && monitors.length > 1 && (
        <Select label={meta.label + " display"} value={st.monitor} options={monitors.map((m) => ({ id: m.index, label: "Display " + (m.index + 1) }))}
          onChange={(v) => patch({ objects: { [id]: { monitor: v, x: null, y: null } } } as never)} />
      )}
      {st.enabled && <Button kind="quiet" onClick={() => patch({ objects: { [id]: { x: null, y: null } } } as never)}>Reset position</Button>}
      <Toggle label={"Show " + meta.label} checked={st.enabled} onChange={(v) => patch({ objects: { [id]: { enabled: v } } } as never)} />
    </Row>
  );
}

export default function Objects() {
  return (
    <Page title="Interactive objects" lead="Objects live on your desktop. Hover one to pick it up, then drag it where you want it. They snap onto window edges and the taskbar.">
      <Section title="Winter toys">
        {TOYS.map((id) => <ObjectRow key={id} id={id} />)}
      </Section>
      <p className="note">Snowman, Christmas tree, lantern and firefly jar are under Customisation → Decorations.</p>
    </Page>
  );
}
