# Winterfall

A Windows desktop ambience application built with Tauri 2, Rust, React and TypeScript.

## Phase 1

The repository contains the Phase 1 application source:
- Dark desktop dashboard with Overview, Environments, Effects, Soundscape and Settings sections
- Seven selectable environment presets
- Persistent local preferences and intensity/performance controls
- Tauri 2 native shell with a Windows system-tray menu and close-to-tray behavior
- Windows MSI and NSIS bundle configuration

## Phase 2 — desktop overlay (initial implementation)

- A second transparent, borderless, full-screen Tauri window, initially hidden
- Click-through behavior so normal desktop interaction can continue
- Canvas-based snowfall with intensity and performance-profile scaling
- A dashboard action to show the overlay
- Overlay reads the dashboard's saved settings and responds to changes

## Phase 3 — weather particle environments

The overlay now supports scene-driven canvas effects:
- Snowfall with drifting flakes
- Rain with angled streaks
- Distant storm with rain and intermittent lightning flashes
- Autumn leaves with rotation and breeze-like drift
- Summer meadow fireflies with pulsing glow
- Mountain mist with soft moving fog banks
- Cherry blossom petals with a fluttering motion

Particle density scales with the dashboard intensity and selected performance profile. The seven environment renderers are implemented. Live weather integration, audio and multi-monitor refinement belong to later roadmap phases. Native Windows runtime behaviour still requires testing.

## Requirements

- Windows 10 or 11, 64-bit
- Node.js 20+
- Rust stable toolchain
- Microsoft C++ Build Tools (Desktop development with C++)
- WebView2 Runtime

## Run in development

1. Open PowerShell in the repository folder.
2. Run `npm install`.
3. Run `npm run tauri dev`.

## Build installers

Run `npm run tauri build`. Installer artifacts should be generated under `src-tauri/target/release/bundle/`.

## Current verification status

Source files have been committed. Automated Windows CI is being used to check the frontend and native Tauri code. Runtime behaviour, tray interaction, and installer generation still need testing on the target laptop. Phase 2 introduced the transparent desktop overlay and particle renderer. Phase 3 provides the seven weather and seasonal particle environments. Phase 4 adds window-aware snow accumulation. The Windows CI pipeline checks both the frontend build and native Tauri compilation; end-to-end interaction still needs to be exercised on a Windows desktop.


## Phase 4 — window-aware snow accumulation

- The Rust desktop service enumerates visible, non-minimised top-level Windows application windows.
- Window bounds use the Desktop Window Manager's visible frame rectangle where available, avoiding invisible resize borders.
- The overlay polls window positions and draws a gradually growing snow cap along visible top edges when the snowfall environment is active.
- Window edges covered by higher-z-order windows are clipped so snow is not deliberately drawn across an obscured edge.
- Accumulation follows a window when it moves or resizes, stops growing while the atmosphere is paused, persists through settings changes, and is discarded after a window closes.
- This first implementation targets the primary display. Multi-monitor coordinate mapping, persistence across application restarts, and native Windows runtime validation remain outstanding.


## Phase 5 — wallpaper and live weather

- A dedicated Weather & Wallpaper dashboard section lets the user search for a city and view current conditions.
- Open-Meteo geocoding and forecast endpoints provide city-based weather without an API key or device-location permission.
- Optional Follow local weather mode maps current conditions to the closest existing Winterfall scene and refreshes the forecast every 30 minutes.
- A local image picker applies a JPG, PNG or BMP image as the actual Windows desktop wallpaper through the native Windows API. The selected image is copied into Winterfall's app-data folder; it is not uploaded.
- Weather requests send the selected city coordinates to Open-Meteo. No location is collected automatically.
- Runtime verification on a Windows desktop is still required, including wallpaper application and weather-driven scene changes.


## Expanded desktop control centre

The development branch now includes a dedicated native Customisation window with:
- Particle colour, size, speed, density, opacity, brightness, gravity, turbulence and wind controls.
- Snow accumulation depth, melting and rain-on-window controls.
- Per-display overlay enablement and monitor discovery. Winterfall creates a transparent overlay window for each connected display.
- Windows startup registration and global shortcuts: Ctrl + Alt + W toggles all overlays; Ctrl + Alt + P pauses or resumes the atmosphere.
- A generated seasonal wallpaper gallery with live previews, wallpaper rotation intervals, weather-matched palettes and restoration of the previous Windows wallpaper.
- A local procedural soundscape studio with winter wind, rain, forest and summer-night profiles and a live volume control.
- Application accent colour, compact layout, weather automation and smoother scene transitions.
- User-created atmosphere presets.

### Wallpaper and animation note

The built-in wallpaper gallery creates static Windows wallpaper images locally. Standard Windows wallpaper setting does not provide native animated-wallpaper playback; Winterfall's animated weather and seasonal particle layer remains a separate transparent desktop overlay. The soundscape is generated locally in the Customisation window and continues playing while that window is hidden; playback ends when Winterfall exits.

The expanded feature branch is under active development. Native behaviour and installer integration still need validation on Windows hardware.


## Extended desktop customisation

The customisation studio now supports:
- Importing personal JPG, PNG and BMP wallpaper collections into Winterfall's app-data folder; GIF is supported by the animated wallpaper engine.
- Assigning imported still wallpapers to weather categories (clear, cloudy, rain, storm or snow), so weather automation can select a matching image.
- Wallpaper rotation across imported images, with the built-in seasonal designs retained as a fallback.
- A native Windows animated wallpaper layer for looping MP4, WebM and GIF media. The layer is hosted behind desktop icons using the Windows desktop WorkerW host and is recreated for connected displays.
- Soundscape playback that survives hiding the customisation studio; closing the studio hides its window rather than destroying its audio context.
- Per-monitor enablement, scene, intensity, particle colour and effect offsets.

Imported media is stored locally under Winterfall's application data directory. Animated wallpaper uses the Windows desktop host and may require runtime validation across different Windows 11 builds and display arrangements. The CI build checks compile-time compatibility; it does not replace on-device testing.


## Phase 6 — continuous soundscapes

The soundscape studio now provides:
- Four locally generated ambience profiles: winter wind, rain, quiet forest and summer night.
- Layered filtered-noise and low-frequency tonal ambience, generated locally without downloaded audio assets or an API.
- Smooth profile crossfades when the selected soundscape changes.
- Optional automatic profile matching for the current desktop scene (snow, rain/storm, mist and meadow), with manual selection available.
- Master volume with a gradual level ramp, plus playback pause, resume and fade-out stop.
- Atmosphere pause/resume also pauses and resumes active sound playback.
- Playback continues while the Customisation window is hidden; the native close action hides that window instead of destroying its WebView and audio context.

Audio playback is started by the user from the Soundscape Studio. It runs in the Winterfall process while the app is running; exiting Winterfall ends playback. Native Windows runtime behaviour, audio quality and hidden-window playback still need verification on the target laptop.


## Phase 7 — interactive desktop objects

- Adds the optional Frostlight ambient object as its own small, transparent native window on each connected display.
- Drag an orb to reposition it; click it to toggle its glow and cycle through four colour treatments.
- The object window is separate from the full-screen click-through particle overlay. Ordinary desktop areas remain available for normal mouse interaction.
- Objects are opt-in and can be hidden from the Customisation Studio.

## Phase 8 — multi-monitor and performance refinement

- Reconciles Winterfall overlay windows against the current Windows display topology while the app is running. Newly connected displays receive an overlay; removed displays have their overlay closed.
- Existing overlays are resized and repositioned using each monitor's scale factor.
- The monitor studio refreshes its display list and retains independent scene, intensity, particle colour, offsets and enablement controls per display.
- Performance profiles now cap both rendering frequency and canvas resolution: Battery saver targets 24 FPS, Balanced 40 FPS and High quality 60 FPS, with particle counts capped to avoid unbounded work.
- Each overlay remains a separate native window; the main dashboard, audio and desktop object windows are independent.

## Phase 9 — Windows packaging and release pipeline

- Application version is now 0.2.0 across the frontend, Tauri configuration and Rust package.
- GitHub Actions builds the frontend, checks native Rust code, and packages both NSIS (.exe) and MSI (.msi) installers on Windows.
- Successful workflow runs upload a 30-day `Winterfall-Windows-Installers` artifact.
- Pushing a version tag such as `v0.2.0` publishes a GitHub Release with both installer formats attached.
- Install mode is per-user for the NSIS installer. The application remains unsigned; Windows SmartScreen may display its normal publisher warning until a code-signing certificate is configured.

### Final validation notes

The source and Windows packaging pipeline are implemented, but CI packaging and actual on-device testing are separate checks. The installer must complete its first Windows Actions run before an installer artifact can be downloaded. The following still require testing on a real Windows desktop: drag behaviour and click-through boundaries for Frostlight, hot-plugging mixed-DPI displays, animated wallpaper WorkerW compatibility, startup registration, sound playback after hiding the studio, and clean install/uninstall. Windows Actions can validate compilation and produce the installer, but cannot prove every desktop-shell behaviour on the target laptop.


## Version 0.3 — Features & Automation

The 0.3 feature centre adds:
- First-launch onboarding and a dedicated Features & Automation window.
- A live system-wide CPU and physical RAM monitor, WebView render-loop FPS, optional WebView heap reporting, and Windows battery status.
- Optional automatic switch to Battery Saver at 25% battery while unplugged.
- Daily scheduled scene changes and hemisphere-aware seasonal scene selection while Winterfall is running.
- Additional interactive objects: firefly, lantern, snow globe and moonlight, alongside Frostlight.
- Ten additional locally generated wallpaper designs, wallpaper import/index search, and animated-wallpaper transition styles.
- Six additional procedural sound profiles: fireplace, ocean, night crickets, quiet café, soft river and soft white noise.
- Imported custom audio stored locally as a separate looping playback layer that continues while the Feature Centre is hidden.
- JSON configuration backup and restore.
- Encrypted WebDAV settings synchronisation using AES-GCM and a user-supplied passphrase.
- Automatic GitHub Releases checks at startup and every six hours.

### Version 0.3 integration notes

- Update discovery is implemented. Silent automatic installation is not enabled yet: Tauri updater signing keys and a protected release secret must be configured before Winterfall can safely install signed updates.
- WebDAV sync requires a provider that supports HTTPS, WebDAV PUT/GET and browser CORS. Credentials are held only in the open Feature Centre window; sync data is encrypted before transfer.
- Scheduled scenes, seasonal automation and battery monitoring operate while Winterfall is running. They are not Windows background services and do not execute after the app exits.
- The performance panel reports Windows system-wide CPU and physical RAM, plus Feature Centre render-loop FPS and WebView heap where exposed by the installed WebView2 runtime.
- Configuration backups contain preferences and wallpaper metadata, not copies of the actual imported media files.
- Imported audio plays as a separate looping layer. It is not yet mixed into the procedural soundscape engine.
- Animated wallpaper transitions apply to the animated wallpaper layer; the Windows static wallpaper API itself changes images immediately.
- Native Windows runtime testing remains required for desktop objects, audio, display scaling, wallpaper hosting and power-state handling.
