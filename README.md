# MomOS

A calm, full-screen launcher for the streaming apps your family already uses.

MomOS opens straight into five large tiles — Netflix, Prime Video, JioHotstar,
ZEE5, and YouTube. Pick one with the arrow keys, a remote, a mouse, or a touch,
and MomOS hands the official website to your normal browser or installed app.
There are no accounts, feeds, recommendations, ads, or video servers inside
MomOS.

Built with Tauri 2, Rust, and a dependency-free vanilla JavaScript frontend.

## Status

- **Version:** 1.0.0 — [published release](https://github.com/vedaprakashkamaraj/momos/releases/tag/v1.0.0).
- **Verified locally:** Linux build, Rust unit tests, and headless UI tests.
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
- Quiet, signed update checks. MomOS never downloads or restarts on its own.
- Local assets only: no runtime fonts, icons, or analytics fetched from the
  network.
- Single-instance behaviour: launching MomOS again focuses the existing window.

## What MomOS is not

MomOS is a launcher, not a streaming client. It does not embed websites, proxy
video, store credentials, scrape catalogs, or bypass any service's terms. Each
service opens in the browser or installed app that the user already trusts.

## Install

Download the latest installer from
[GitHub Releases](https://github.com/vedaprakashkamaraj/momos/releases/latest).

| Platform | Recommended file |
| --- | --- |
| Windows 10/11 | `MomOS_*_x64-setup.exe` |
| macOS Intel + Apple Silicon | `MomOS_*_universal.dmg` |
| Ubuntu / Debian | `MomOS_*_amd64.deb` |
| Fedora / RHEL | `MomOS-*.x86_64.rpm` |
| Arch Linux / other Linux | `MomOS_*_amd64.AppImage` |

### Linux notes

- **AppImage** is the only Linux build supported by the built-in auto-updater.
  Make it executable and run it:
  ```bash
  chmod +x MomOS_*_amd64.AppImage
  ./MomOS_*_amd64.AppImage
  ```
- **deb** and **rpm** packages are installed and upgraded by your system package
  manager. They do not use the in-app updater.
  ```bash
  sudo apt install ./MomOS_*_amd64.deb
  sudo dnf install ./MomOS-*.x86_64.rpm
  ```
- Arch Linux can run the AppImage directly. A native pacman package is not
  published, so pacman cannot manage MomOS updates.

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
- **Launch at startup** — registers MomOS with the OS login items.

Settings live in a small JSON file outside the install directory, so installers
and updates never erase them:

- Linux: `~/.config/com.momos.launcher/settings.json`
- macOS: `~/Library/Application Support/com.momos.launcher/settings.json`
- Windows: `%APPDATA%\com.momos.launcher\settings.json`

## Updates

MomOS checks quietly about 20 seconds after launch and then every six hours.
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
git clone https://github.com/vedaprakashkamaraj/momos.git
cd momos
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
cd src-tauri && cargo test

# Headless UI tests (real frontend, mocked Tauri bridge)
npm run test:ui

# Everything CI checks
./scripts/check.sh
```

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
  repository was developed and interactively tested on Linux; interactive
  Windows/macOS playback is covered by the manual checklist, not by headless
  tests.
- Linux auto-update is AppImage-only, a Tauri limitation.
- macOS releases are not notarised unless Apple signing credentials are added.

## License

MIT. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Brand names and logos are trademarks of their respective owners.
