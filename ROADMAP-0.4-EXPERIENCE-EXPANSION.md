# Winterfall 0.4+ — Experience Expansion

This roadmap tracks the remaining experience and reliability work requested after Winterfall 0.3. Items here are planned until implemented, tested, and checked off in a release. A roadmap entry is not a claim that the feature already exists.

## 1. Finish the 0.3 foundations

- [ ] **Signed automatic updates:** configure Tauri updater signing, protected CI secrets, release manifests, update download, signature verification, user-approved installation, rollback/error handling, and an update test on Windows.
- [ ] **Background cloud synchronisation:** add opt-in scheduled sync, conflict detection/resolution, sync status, retry/backoff, credential storage using Windows Credential Manager, and clear encryption/key-recovery guidance. Retain encrypted WebDAV support.
- [ ] **Multiple schedules:** support multiple weekly/day-specific time windows, scene selection, enable/disable, priority rules, and schedule preview.
- [ ] **Windows background automation:** use a proper Windows-supported background/startup mechanism with explicit user consent, lifecycle controls, and clean shutdown. Do not claim automation runs after exit until verified.
- [ ] **Complete backup/restore:** bundle imported wallpapers, audio, presets, tags, object positions and settings; validate archive contents and sizes; preview restore; support selective restore and safe rollback.
- [ ] **Static wallpaper transitions:** investigate a reliable Windows wallpaper transition host; gracefully fall back to immediate switching when unsupported.

## 2. Desktop objects and ambience

- [ ] Add more interactive desktop objects with distinct animations and behaviours.
- [ ] Support dragging, repositioning and resizing objects.
- [ ] Persist each object's position, scale and visibility per monitor.
- [ ] Add more particle environments and variations while preserving existing scenes.
- [ ] Improve weather-specific effects and scene transitions.
- [ ] Add per-layer sound volume controls.
- [ ] Add audio fade-in/fade-out and crossfades when changing scenes.
- [ ] Support multiple imported audio tracks, playlists, shuffle and repeat.
- [ ] Ensure object interaction does not interfere with normal desktop clicks or window controls.

## 3. Wallpaper library

- [ ] Expand the curated built-in wallpaper collection.
- [ ] Add online wallpaper discovery with source attribution, preview, filtering and explicit download/import.
- [ ] Add favourites, collections and user-defined tags.
- [ ] Improve search and filters across built-in and imported wallpapers.
- [ ] Add recommendations based on user-selected time, weather and seasonal preferences.
- [ ] Improve animated wallpaper decoding, frame pacing, memory limits and pause-on-resource-pressure behaviour.
- [ ] Make wallpaper source, file size, resolution and animation status visible.

## 4. Customisation and presets

- [ ] Add more interface themes and accent palettes, including accessible contrast options.
- [ ] Save and apply complete desktop presets (scene, particles, wallpaper, sound, objects, schedules and per-monitor settings).
- [ ] Import/export themes and presets with versioned validation.
- [ ] Support independent atmosphere and wallpaper settings per monitor.
- [ ] Expose object animation, scale, opacity and behaviour settings.
- [ ] Add granular performance controls with safe defaults and reset-to-recommended.

## 5. Performance, compatibility and reliability

- [ ] Add overlay-specific FPS measurement rather than relying only on the Feature Centre render loop.
- [ ] Add GPU usage where Windows and hardware expose reliable metrics; clearly show unavailable metrics.
- [ ] Add optional CPU, RAM, GPU, battery and frame-rate history with bounded local retention.
- [ ] Add adaptive resource optimisation based on battery, foreground workload and user-selected limits.
- [ ] Improve monitor hot-plug/reconnect handling and mixed-DPI/mixed-refresh-rate support.
- [ ] Test sleep, wake, hibernation, lock/unlock and user-session changes.
- [ ] Audit hidden windows, audio, timers and overlays for unnecessary resource consumption.
- [ ] Add automated tests for settings migration, backup validation, scheduling, update manifests and scene selection.
- [ ] Add diagnostic logs and a user-controlled export of diagnostics.
- [ ] Add opt-in crash reporting only with clear disclosure and privacy controls.

## 6. Quality of life

- [ ] Improve onboarding with a preview, accessibility options and a way to revisit the guide.
- [ ] Add search across Winterfall settings and controls.
- [ ] Add a notification centre for update, automation and sync events.
- [ ] Add a one-click restore-defaults action with confirmation and backup.
- [ ] Add reusable settings/preset import and export flows.
- [ ] Allow users to customise global keyboard shortcuts and resolve shortcut conflicts.
- [ ] Improve actionable error messages and diagnostic logging.
- [ ] Add optional crash reports with consent and a review-before-send step.

## 7. Release engineering

- [ ] Test all features on a real Windows 11 desktop, including the target laptop's integrated-graphics and memory constraints.
- [ ] Fix issues found in clean-install, upgrade and long-running-session testing.
- [ ] Code-sign Windows installers and updater packages.
- [ ] Configure and test signed Tauri updates end to end.
- [ ] Test install, update, repair, rollback and uninstall.
- [ ] Test upgrade paths from earlier Winterfall releases while preserving user data.
- [ ] Publish release notes, screenshots, feature documentation and troubleshooting guidance.
- [ ] Define a privacy policy for cloud sync, diagnostics and any future online wallpaper discovery.

## Suggested delivery sequence

### 0.4 — Finish and deepen
Signed update foundation, multiple schedules, better object interaction, sound controls/crossfades, wallpaper collections, backup media support, and core reliability fixes.

### 0.5 — Automation and sync
Opt-in background automation, scheduled cloud sync with conflict handling, seasonal/weather rules, and richer presets.

### 0.6 — Performance and library
Overlay-specific performance metrics, adaptive resource management, expanded wallpaper discovery/library, and compatibility hardening.

### 1.0 — Release quality
Code signing, full update/rollback validation, clean install/upgrade/uninstall testing, accessibility, documentation and final Windows 11 verification.

## Completion policy

A feature is complete only when:
1. The implementation is present in the application.
2. It has sensible failure handling and does not silently discard user data.
3. Its behaviour and limitations are documented.
4. Relevant automated checks pass.
5. Windows runtime testing is completed where the feature depends on Windows desktop behaviour.

Do not mark features complete merely because a settings control or roadmap entry exists.
