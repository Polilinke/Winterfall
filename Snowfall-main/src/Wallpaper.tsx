import { useEffect, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";

/** Full-screen window parked behind the desktop icons that plays the chosen animated wallpaper. */
export default function Wallpaper() {
  const [media, setMedia] = useState("");
  const [kind, setKind] = useState<"video" | "gif">("video");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    invoke<string>("get_animated_wallpaper_path")
      .then((path) => {
        setMedia(convertFileSrc(path));
        setKind(path.toLowerCase().endsWith(".gif") ? "gif" : "video");
      })
      .catch(() => setFailed(true));
    document.documentElement.style.cssText = "margin:0;width:100%;height:100%;overflow:hidden;background:#000";
    document.body.style.cssText = "margin:0;width:100%;height:100%;overflow:hidden;background:#000";
  }, []);

  const fill = { width: "100%", height: "100%", objectFit: "cover" as const };
  if (failed || !media) return <div style={{ width: "100vw", height: "100vh", background: "#000" }} />;
  return (
    <div style={{ position: "fixed", inset: 0, overflow: "hidden", background: "#000", pointerEvents: "none" }}>
      {kind === "gif" ? <img src={media} alt="" style={fill} /> : <video src={media} autoPlay muted loop playsInline onError={() => setFailed(true)} style={fill} />}
    </div>
  );
}
