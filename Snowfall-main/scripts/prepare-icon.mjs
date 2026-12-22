import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const iconDirectory = fileURLToPath(new URL("../src-tauri/icons/", import.meta.url));
const encodedIcon = readFileSync(new URL("../src-tauri/icons/icon.ico.base64", import.meta.url), "utf8").trim();

mkdirSync(iconDirectory, { recursive: true });
writeFileSync(new URL("../src-tauri/icons/icon.ico", import.meta.url), Buffer.from(encodedIcon, "base64"));
