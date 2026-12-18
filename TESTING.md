# Testing ZeroOS

ZeroOS has two automated suites: Rust unit tests for the backend and a headless
Playwright suite for the real frontend. Neither suite needs a real streaming
account, network access to a streaming service, or a desktop session.

The project has been renamed; re-run these checks against ZeroOS before publishing a new release.

## Quick commands

```bash
# Rust unit tests (11 tests)
cd src-tauri && cargo test

# Headless UI tests (21 checks)
npm run test:ui

# Formatting and lints
cd src-tauri && cargo fmt --all -- --check
cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings

# Everything above
./scripts/check.sh
```

The UI suite needs Chromium for Playwright:

```bash
npx playwright install --with-deps chromium
```

## Historical local results (MomOS v1.0.0)

The prior MomOS build was verified on Linux (Arch/Omarchy host, Rust 1.100, Node 26, WebKitGTK 4.1):

| Suite | Result |
| --- | --- |
| `cargo fmt --check` | pass |
| `cargo clippy -D warnings` | pass |
| `cargo test` | 11 passed |
| `npm run test:ui` | 21 passed |
| `npm run build:linux` | pass: deb 2.90 MiB, rpm 2.90 MiB, AppImage 101.77 MiB |
| Signed updater artifacts | pass: `.sig` for deb, rpm, and AppImage |
| AppImage end-to-end smoke | pass on Hyprland Wayland (see below) |

Windows and macOS binaries cannot be produced or interactively tested from this
Linux host. The CI workflows compile all three operating systems and the release
workflow builds native installers on GitHub's Windows and macOS runners. That is
build coverage, not interactive playback testing.

## Linux end-to-end smoke test

The original release AppImage was launched with a temporary `MOMOS_CONFIG_DIR` and a stub
`xdg-open` on `PATH` that recorded the exact URL instead of opening a browser.
This exercises the real window, real keyboard handling, the real Rust command
layer, and the real OS-handler handoff without signing in to a service.

Environment: Arch/Omarchy, Hyprland 0.56.2 on Wayland, WebKitGTK 4.1,
`MomOS_1.0.0_amd64.AppImage`.

| Action | Result |
| --- | --- |
| Start AppImage | Window appears, starts focused on Netflix |
| `Right` ×3, `Enter` | `https://www.zee5.com` recorded |
| `End`, `Enter` | `https://www.youtube.com` recorded |
| `Home`, `Enter` | `https://www.netflix.com` recorded |
| `S` → `Tab` → `Space` | Full-screen enabled; `settings.json` has `startFullscreen: true` |
| `Escape`, `Escape` | Full-screen disabled; `settings.json` has `startFullscreen: false` |
| Close window | Process exits cleanly |

One Linux compatibility fix came out of this test: WebKitGTK's DMA-BUF renderer
aborted before the window appeared on this Wayland setup. `src-tauri/src/main.rs`
now sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` on Linux unless the user already set
it. The shared-memory renderer is sufficient for this lightweight UI. After the
fix, the AppImage starts natively on Wayland.

Not covered by this smoke test: real browser sign-in and playback, Windows,
macOS, and the signed update download over the network.

## Rust unit tests

`src-tauri/src/apps.rs`

- The catalog contains exactly the five expected services in order.
- IDs are unique.
- Every URL is HTTPS and on the official `.com` host.
- Lookups are strict and reject unknown or URL-shaped IDs.

`src-tauri/src/launch.rs`

- Each allowed ID opens the exact official URL.
- Unknown IDs are rejected before the OS opener is called.
- Opener failures include the service name but no unsafe fallback.

`src-tauri/src/config.rs`

- First-run defaults are full-screen on, autostart off.
- Settings round-trip through JSON.
- Atomic writes leave no temporary files.
- Missing or corrupt files fall back to defaults.
- Unknown fields from newer versions are ignored.
- Save errors are returned, not panicked.

## Headless UI tests

`tests/ui/run-ui-tests.mjs` serves the real `src/` directory and injects a mock
Tauri bridge before page scripts run. The suite checks:

### Dashboard and launching

- All five tiles render with exactly one visible focus.
- Official names, accessible labels, and local logo files are used.
- The 1600×1000 layout has no horizontal overflow.
- Arrow keys move focus and wrap at the edges.
- Enter launches the focused app through the `launch_app` command.
- Clicking a tile launches the clicked app.
- Launch failures show a friendly toast and never leak the raw backend error.
- The launch overlay appears and clears without trapping focus.

### Full-screen and settings

- Escape leaves full-screen and persists `startFullscreen: false`.
- Settings contains exactly two rows: *Start fullscreen* and *Launch at startup*.
- Both switches toggle through their backend commands and update `aria-checked`.
- Tab focus is trapped inside the settings dialog.
- Escape closes settings and returns focus to the previously focused tile.

### Updates

- An update-available event shows a notice without stealing focus.
- The notice opens a modal with the new version and release notes.
- Install progress is rendered from `zeroos:update-progress`.
- Completion changes the primary action to **Restart now**.
- **Restart now** sends the `restart_app` command.
- A manual check with no update shows *ZeroOS is up to date.*
- Closing the update modal restores focus to a visible element.

### Responsive, accessibility, and motion

- 900×700 switches to a horizontally scrollable, snap-aligned row with the touch
  hint visible and no page overflow.
- Focusing an off-screen tile scrolls it into view.
- 390×844 keeps tiles large, hides the clock, and uses the swipe row.
- Every interactive control has an accessible name.
- `prefers-reduced-motion` removes animation time.
- No console errors or page errors occur during the main flow or responsive runs.

## Manual test checklist

Run this on each platform before calling a release good. Mark the operating
system and build type you used.

### Install and first launch

- [ ] Installer completes without administrator rights on Windows (per-user NSIS).
- [ ] First launch opens full-screen with all five tiles visible.
- [ ] No flash of an empty or undecorated window before the dashboard appears.
- [ ] Launching ZeroOS a second time focuses the existing window instead of
      opening a duplicate.

### Every service

- [ ] Netflix opens `https://www.netflix.com` in the default browser or app.
- [ ] Prime Video opens `https://www.primevideo.com`.
- [ ] JioHotstar opens `https://www.jiohotstar.com`.
- [ ] ZEE5 opens `https://www.zee5.com`.
- [ ] YouTube opens `https://www.youtube.com`.
- [ ] The correct service opens for the tile that was focused or clicked.
- [ ] Signing in and playing a title works in the browser/app; ZeroOS itself is
      not expected to handle login, DRM, or playback.

### Keyboard, mouse, touch, controller

- [ ] Arrow keys move focus in every direction and wrap at the edges.
- [ ] Enter and Space launch the focused tile.
- [ ] Escape leaves full-screen when no dialog is open.
- [ ] Escape closes settings and the update dialog.
- [ ] Home and End jump to the first and last tile.
- [ ] Mouse click and touch tap launch the correct tile.
- [ ] A gamepad D-pad/stick moves focus; A/Cross launches; B/Circle goes back.

### Settings and persistence

- [ ] Settings opens with `S` and the gear button.
- [ ] Start fullscreen turns full-screen on and off immediately.
- [ ] Launch at startup adds/removes ZeroOS from the OS login items.
- [ ] Quit and relaunch: both choices persist.
- [ ] Install an update over the top: both choices still persist.
- [ ] Corrupting or deleting `settings.json` falls back to defaults without a
      crash.

### Updates

- [ ] With no newer release, **Check for updates** shows *ZeroOS is up to date.*
- [ ] With a newer published release, a notice appears without moving focus.
- [ ] Opening the notice shows the correct version and notes.
- [ ] Installing shows progress and completes only after user approval.
- [ ] Restarting opens the new version and keeps settings.
- [ ] A tampered or unsigned update is rejected by signature verification.
- [ ] Auto-update works for the Linux AppImage; deb/rpm upgrades use the package
      manager.

### Visual and performance

- [ ] Dashboard fills the screen without scrollbars at 1920×1080 and 1366×768.
- [ ] Narrow window switches to the swipeable row without page overflow.
- [ ] Text is readable from TV distance and focus is obvious.
- [ ] Startup feels immediate; idle CPU is near zero; no background services are
      installed other than the OS autostart entry.
- [ ] No network requests are made by the dashboard itself.

## Published release verification (v1.0.0)

The first public release was built by GitHub Actions on native runners and
published on 2026-12-03 under the MomOS name. The following results describe that historical release, not a newly built ZeroOS release.

| Check | Result |
| --- | --- |
| `Release` workflow (run 47131137683) | success on all three jobs |
| Linux build (`ubuntu-22.04`) | 6m12s |
| Windows build (`windows-latest`) | 6m24s |
| macOS universal build (`macos-latest`) | 8m5s |
| `CI` workflow on `main` (run 47131117975) | success |
| Updater endpoint `releases/latest/download/latest.json` | HTTP 200, valid JSON |
| Asset download with `Accept: application/octet-stream` | HTTP 206 redirect, correct ELF bytes |

Release assets:

| Platform | Assets |
| --- | --- |
| Windows | `MomOS_1.0.0_x64-setup.exe`, `MomOS_1.0.0_x64_en-US.msi` |
| macOS (universal) | `MomOS_1.0.0_universal.dmg`, `MomOS_1.0.0_universal.app.tar.gz` |
| Ubuntu/Debian | `MomOS_1.0.0_amd64.deb` |
| Fedora/RHEL | `MomOS-1.0.0-1.x86_64.rpm` |
| Any Linux | `MomOS_1.0.0_amd64.AppImage` |
| Updater | `latest.json` plus `.sig` for every updater bundle |

Every updater signature was verified offline against the public key embedded in
`src-tauri/tauri.conf.json` using `minisign-verify` 0.3.0. All five checked
bundles passed: AppImage, NSIS setup, macOS `.app.tar.gz`, deb, and rpm. The
embedded public key also matches `~/.tauri/momos.key.pub`.

Not yet exercised end to end: installing a **newer** signed release over 1.0.0.
That requires publishing a 1.0.1 build and completing the user-approved download
and restart on each platform. The check endpoint, download redirect, and
signatures are verified; the remaining step is a real version upgrade.

## What is not automated

- Real service login, playback, DRM, or regional availability.
- Browser/app selection by the operating system on Windows and macOS.
- macOS Gatekeeper/notarisation behaviour.
- Windows SmartScreen reputation.
- Network conditions during a real signed update download.
- Gamepad hardware (the frontend polling logic is covered only indirectly).

Record these results in the release notes or an internal test log. Do not claim
they passed unless they were actually run on that platform.
