import { emit, listen } from "@tauri-apps/api/event";
import { DEFAULT_SETTINGS, mergeKnown, migrateV1, type Settings } from "./schema";

const KEY = "snowfall-settings-v2";
const OLD_KEY = "winterfall-settings";
const EVENT = "snowfall://settings";
const SOURCE = Math.random().toString(36).slice(2);

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return mergeKnown(DEFAULT_SETTINGS, JSON.parse(raw));
    const old = localStorage.getItem(OLD_KEY);
    if (old) return mergeKnown(DEFAULT_SETTINGS, migrateV1(JSON.parse(old)));
  } catch {
    /* fall through to defaults */
  }
  return structuredClone(DEFAULT_SETTINGS);
}

let state: Settings = load();
const listeners = new Set<() => void>();

export const getSettings = (): Settings => state;

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage may be unavailable; settings then last for this session only */
  }
}

function notify(): void {
  listeners.forEach((l) => l());
}

export function patchSettings(patch: DeepPartial<Settings>): void {
  state = mergeKnown(state, patch);
  persist();
  notify();
  void emit(EVENT, { source: SOURCE, settings: state }).catch(() => {});
}

export function resetSettings(): void {
  state = structuredClone(DEFAULT_SETTINGS);
  persist();
  notify();
  void emit(EVENT, { source: SOURCE, settings: state }).catch(() => {});
}

/** Listen for changes made in other windows. Call once per window. */
export function startSettingsSync(): () => void {
  let off: (() => void) | undefined;
  void listen<{ source: string; settings: Settings }>(EVENT, (e) => {
    if (e.payload.source === SOURCE) return;
    state = mergeKnown(DEFAULT_SETTINGS, e.payload.settings);
    notify();
  }).then((f) => (off = f)).catch(() => {});
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      state = mergeKnown(DEFAULT_SETTINGS, JSON.parse(e.newValue));
      notify();
    } catch {
      /* ignore malformed value */
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    off?.();
    window.removeEventListener("storage", onStorage);
  };
}
