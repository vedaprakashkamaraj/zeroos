<div align="center">

<img src="assets/icon-source.png" alt="ZeroOS icon" width="112">

# ZeroOS

**Your streaming apps. One simple home.**

A lightweight, full-screen desktop launcher for the services your family already uses.

[![License: MIT](https://img.shields.io/github/license/vedaprakashkamaraj/zeroos?style=flat-square)](LICENSE)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-backend-000000?style=flat-square&logo=rust)](https://www.rust-lang.org/)
[![CI](https://img.shields.io/github/actions/workflow/status/vedaprakashkamaraj/zeroos/ci.yml?style=flat-square&label=CI)](https://github.com/vedaprakashkamaraj/zeroos/actions/workflows/ci.yml)

[Download](#install) · [Features](#features) · [Build](#run-from-source) · [Documentation](#project-layout)

</div>

---

ZeroOS opens straight into five large tiles — Netflix, Prime Video, JioHotstar,
ZEE5, and YouTube. Pick one with the arrow keys, a remote, a mouse, or a touch,
and ZeroOS hands the official website to your normal browser or installed app.
There are no accounts, feeds, recommendations, ads, or video servers inside
ZeroOS.

Built with Tauri 2, Rust, and a dependency-free vanilla JavaScript frontend.

## Status

- **Source version:** 1.0.0. Renamed from MomOS; the [published v1.0.0 release](https://github.com/vedaprakashkamaraj/zeroos/releases/tag/v1.0.0) still contains the original MomOS installers.
- **Previous MomOS verification:** Linux build, Rust unit tests, and headless UI tests. The rebranded binaries require a new release and verification.
- **CI builds:** Linux, Windows 10/11, and macOS (Intel + Apple Silicon).
- **Auto-updates:** signed GitHub Releases; the user approves every install.
- **Not included:** content playback, account management, scraping, DRM, or
  embedded video.

## Features

- Five large, clearly labelled tiles with official names and local logo assets.
- Opens each service's official site through the OS default handler:
  - `https://www.netflix.com`
  - `https://www.primevideo.com`
  - `https://www.jiohotstar.com`
  - `https://www.zee5.com`
  - `https://www.youtube.com`
- Keyboard navigation: arrows, Enter, Escape, Home/End, and `S` for settings.
- Mouse, touch, and gamepad support.
- Full-screen TV layout on laptops and TVs; a single swipeable row on narrow
  screens.
- Two preferences only: start full-screen and launch at startup.
- Quiet, signed update checks. ZeroOS never downloads or restarts on its own.
- Local assets only: no runtime fonts, icons, or analytics fetched from the
  network.
- Single-instance behaviour: launching ZeroOS again focuses the existing window.

## What ZeroOS is not

ZeroOS is a launcher, not a streaming client. It does not embed websites, proxy
video, store credentials, scrape catalogs, or bypass any service's terms. Each
service opens in the browser or installed app that the user already trusts.

## Install

Download the latest installer from
[GitHub Releases](https://github.com/vedaprakashkamaraj/zeroos/releases/latest).

> The v1.0.0 release still uses the MomOS name. The file patterns below describe
> the existing installer and the next ZeroOS release after it is built and published.

| Platform | Existing v1.0.0 (MomOS) | Future ZeroOS release |
| --- | --- | --- |
| Windows 10/11 | `MomOS_*_x64-setup.exe` | `ZeroOS_*_x64-setup.exe` |
| macOS Intel + Apple Silicon | `MomOS_*_universal.dmg` | `ZeroOS_*_universal.dmg` |
| Ubuntu / Debian | `MomOS_*_amd64.deb` | `ZeroOS_*_amd64.deb` |
| Fedora / RHEL | `MomOS-*.x86_64.rpm` | `ZeroOS-*.x86_64.rpm` |
| Arch Linux / other Linux | `MomOS_*_amd64.AppImage` | `ZeroOS_*_amd64.AppImage` |

### Linux notes

- **AppImage** is the only Linux build supported by the built-in auto-updater.
  Make it executable and run it (use the MomOS filename for v1.0.0):
  ```bash
  chmod +x ZeroOS_*_amd64.AppImage
  ./ZeroOS_*_amd64.AppImage
  ```
- **deb** and **rpm** packages are installed and upgraded by your system package
  manager. They do not use the in-app updater.
  ```bash
  sudo apt install ./ZeroOS_*_amd64.deb
  sudo dnf install ./ZeroOS-*.x86_64.rpm
  ```
- Arch Linux can run the AppImage directly. A native pacman package is not
  published, so pacman cannot manage ZeroOS updates.

### macOS notes

The release DMG is ad-hoc signed but not notarised with an Apple Developer ID
unless you add your own signing credentials. On first launch, macOS may ask you
to confirm opening an app downloaded from the internet.

## Use it

| Input | Action |
| --- | --- |
| Left / Right / Up / Down | Move between tiles |
| Enter / Space | Open the focused service |
| Escape | Leave full-screen, close a dialog, or dismiss the launch screen |
| Home / End | Jump to the first or last tile |
| `S` | Open settings |
| Mouse / touch | Click or tap a tile |
| Gamepad | D-pad / left stick to move, A/Cross to open, B/Circle to go back |

Settings contains exactly two switches:

- **Start fullscreen** — also remembers the last full-screen state.
- **Launch at startup** — registers ZeroOS with the OS login items.

Settings live in a small JSON file outside the install directory, so ordinary
updates preserve them. The ZeroOS rebrand changes the application identifier;
if upgrading from MomOS, copy the old settings (if desired) from
`com.momos.launcher` to the corresponding new directory and disable any old
startup entry before enabling ZeroOS at startup:

- Linux: `~/.config/com.zeroos.launcher/settings.json`
- macOS: `~/Library/Application Support/com.zeroos.launcher/settings.json`
- Windows: `%APPDATA%\com.zeroos.launcher\settings.json`

## Updates

ZeroOS checks quietly about 20 seconds after launch and then every six hours.
When a newer signed release exists, a small notice appears. Opening it shows the
version and release notes. Nothing downloads until the user chooses **Install
update**; nothing restarts until the user chooses **Restart now**.

Update checks are skipped while a launch overlay or dialog is open, and the app
never interrupts a service you just opened. The updater verifies the release
signature before installing, and settings are preserved because they live
outside the app bundle.

> Linux auto-updates require the AppImage build. deb/rpm installs are upgraded
> through the system package manager.

## Run from source

Requirements:

- Node.js 20 or newer and npm
- Rust 1.77.2 or newer with `rustfmt` and `clippy`
- Platform build dependencies listed in [BUILD.md](BUILD.md)

```bash
git clone https://github.com/vedaprakashkamaraj/zeroos.git
cd zeroos
npm ci
npm run dev
```

Build a release for the current operating system:

```bash
npm run build
```

Build Linux AppImage, deb, and rpm packages:

```bash
npm run build:linux
```

Output is written to `src-tauri/target/release/bundle/`.

## Test

```bash
# Rust unit tests
(cd src-tauri && cargo test)

# Headless UI tests (real frontend, mocked Tauri bridge)
npm run test:ui

# Everything CI checks
./scripts/check.sh
```

Run each command from the repository root unless it changes directories.

The UI suite runs the real `src/` frontend in Chromium with a mocked Tauri
bridge. It covers navigation, launching, settings, update flow, responsive
layout, reduced motion, and accessible names. See [TESTING.md](TESTING.md) for
coverage and the manual checklist.

## Project layout

```text
.
├── src/                     Vanilla HTML, CSS, JavaScript frontend
│   ├── app.js               Navigation, overlays, update UI, gamepad
│   ├── index.html           Dashboard markup
│   ├── styles.css           Dark TV-style theme and responsive layout
│   ├── js/bridge.js         Tauri bridge with browser preview fallback
│   └── assets/              Local font and brand logos
├── src-tauri/               Rust backend and Tauri configuration
│   └── src/
│       ├── apps.rs          Hard-coded, allow-listed service catalog
│       ├── config.rs        Two-boolean settings with atomic writes
│       ├── launch.rs        OS URL opener abstraction
│       ├── updates.rs       Signed update check/download
│       └── lib.rs           Commands, window lifecycle, startup preferences
├── tests/ui/                Playwright UI suite
├── .github/workflows/       CI and signed release workflows
├── ARCHITECTURE.md          How the pieces fit together
├── BUILD.md                 Build, signing, and release instructions
└── TESTING.md               Automated coverage and manual checklist
```

## Privacy and security

- No analytics, telemetry, accounts, or remote configuration.
- The service catalog and URLs are compiled into the app. The frontend can only
  request one of five fixed IDs; it cannot ask the backend to open an arbitrary
  URL.
- The webview uses a restrictive Content Security Policy and loads no remote
  scripts, styles, fonts, or images.
- Settings are written atomically to the user's config directory.
- Updates must be signed with the private key matching the public key embedded
  in `tauri.conf.json`.

## Known limitations

- Real playback, login, and DRM handling belong to each streaming service and
  the user's browser; they are not automated by this repository.
- Windows and macOS builds are produced by CI on their native runners. This
  original MomOS release was developed and interactively tested on Linux; interactive
  Windows/macOS playback is covered by the manual checklist, not by headless
  tests.
- Linux auto-update is AppImage-only, a Tauri limitation.
- macOS releases are not notarised unless Apple signing credentials are added.

## License

MIT. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Brand names and logos are trademarks of their respective owners.
