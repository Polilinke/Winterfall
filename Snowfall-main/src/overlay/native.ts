import { invoke } from "@tauri-apps/api/core";
import type { DesktopState } from "../engine/types";

export const getDesktopState = () => invoke<DesktopState>("get_desktop_state");

export interface PowerStatus {
  on_battery: boolean;
  percent: number;
}
export const getPowerStatus = () => invoke<PowerStatus>("get_power_status");

export interface MonitorInfo {
  index: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scale_factor: number;
}
export const getMonitors = () => invoke<MonitorInfo[]>("get_monitors");
export const refreshDisplays = () => invoke<MonitorInfo[]>("refresh_display_windows");
