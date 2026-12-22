import { useSyncExternalStore } from "react";
import { getSettings, patchSettings, subscribe } from "./store";
import type { Settings } from "./schema";

export function useSettings(): [Settings, typeof patchSettings] {
  const s = useSyncExternalStore(subscribe, getSettings, getSettings);
  return [s, patchSettings];
}
