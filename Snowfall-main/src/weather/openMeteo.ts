/**
 * Weather lookup (Open-Meteo, no API key). Deliberately NOT wired into the UI yet: weather-driven scenes are a
 * later phase. When that phase starts, call `lookupCurrent` and feed the result to
 * `patchSettings({ environment: environmentForWeatherCode(code) })` - that is the only integration point needed.
 */
import type { EnvironmentId } from "../engine/types";

export interface Place {
  name: string;
  latitude: number;
  longitude: number;
}

export async function findPlace(query: string): Promise<Place | null> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1`);
  const j = await r.json();
  const p = j?.results?.[0];
  return p ? { name: p.name, latitude: p.latitude, longitude: p.longitude } : null;
}

export async function lookupCurrent(p: Place): Promise<{ code: number; temperature: number }> {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code`);
  const j = await r.json();
  return { code: j.current.weather_code, temperature: j.current.temperature_2m };
}

export function environmentForWeatherCode(code: number): EnvironmentId {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code === 45 || code === 48) return "mist";
  return "meadow";
}
