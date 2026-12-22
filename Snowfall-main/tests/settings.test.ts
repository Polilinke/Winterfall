import { DEFAULT_SETTINGS, mergeKnown, migrateV1, buildConfig } from "../src/settings/schema";
let fails = 0;
const check = (n: string, ok: boolean) => { console.log((ok ? "PASS" : "FAIL") + "  " + n); if (!ok) fails++; };

const a = mergeKnown(DEFAULT_SETTINGS, { intensity: 80, bogus: 1, objects: { tree: { enabled: true, x: 10, y: 20 } } });
check("merge keeps known keys and drops unknown", a.intensity === 80 && !("bogus" in a));
check("nested object merge keeps siblings", a.objects.tree.enabled && a.objects.plough.enabled === false && a.objects.tree.x === 10);
const b = mergeKnown(a, { objects: { tree: { x: null, y: null } } });
check("object position can be reset to null", b.objects.tree.x === null && b.objects.tree.enabled === true);
check("wrong types are ignored", mergeKnown(DEFAULT_SETTINGS, { intensity: "x" }).intensity === 58);
const m = mergeKnown(mergeKnown(DEFAULT_SETTINGS, { monitors: { 0: true } }), { monitors: { 1: false } });
check("monitor map merges instead of replacing", m.monitors[0] === true && m.monitors[1] === false);
const v1 = migrateV1({ scene: "rain", intensity: 70, performance: "Low", particleColor: "#ffffff" });
check("old settings migrate", v1.environment === "rain" && v1.intensity === 70 && v1.profile === "low" && v1.colour === "#ffffff");
const cfg = buildConfig({ ...DEFAULT_SETTINGS, intensity: 50, wind: -50, profile: "high" });
check("settings map onto the engine config", cfg.intensity === 0.5 && cfg.wind === -0.5 && cfg.profile.maxParticles === 2600);
check("battery saver forces the low profile", buildConfig(DEFAULT_SETTINGS, true).profile.maxParticles === 650);
if (fails) process.exit(1);
