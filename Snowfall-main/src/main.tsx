import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import OverlayApp from "./overlay/OverlayApp";
import { startSettingsSync } from "./settings/store";
import Wallpaper from "./Wallpaper";
import "./ui/ui.css";

const q = new URLSearchParams(window.location.search);
const isOverlay = q.get("overlay") === "1";
const isWallpaper = q.get("wallpaper") === "1";

if (!isOverlay && !isWallpaper) startSettingsSync();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>{isOverlay ? <OverlayApp /> : isWallpaper ? <Wallpaper /> : <App />}</React.StrictMode>,
);
