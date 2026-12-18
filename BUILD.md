# Building ZeroOS

ZeroOS is a Tauri 2 application. The frontend is plain HTML/CSS/JavaScript and
needs no bundler; Tauri serves `src/` directly. All packaging happens through the
Tauri CLI.

## Toolchain

| Tool | Version |
| --- | --- |
| Node.js | 20 or newer (CI uses the current LTS) |
| npm | bundled with Node.js |
| Rust | 1.77.2 or newer |
| Tauri CLI | installed by `npm ci` (`@tauri-apps/cli` 2.x) |

Install dependencies once from the repository root:

```bash
npm ci
```

The lockfile is committed. Use `npm ci` in automation and releases; it installs
exactly the tested versions.

## Platform prerequisites

### Linux (Ubuntu / Debian)

```bash
sudo apt-get update
sudo apt-get install -y \
  build-essential curl wget file \
  libwebkit2gtk-4.1-dev \
  libgtk-3-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  libxdo-dev \
  libssl-dev \
  patchelf \
  rpm
```

Notes:

- `libwebkit2gtk-4.1-dev` is required by Tauri 2. Older 4.0 packages will not
  build this project.
- `patchelf` is needed for AppImage bundling.
- `rpm` provides `rpmbuild`, needed for the `.rpm` bundle.
- On distributions that still name the indicator package `libappindicator3-dev`,
  install that instead.

### Fedora

```bash
sudo dnf install \
  webkit2gtk4.1-devel gtk3-devel libappindicator-gtk3-devel \
  librsvg2-devel openssl-devel rpm-build patchelf
```

For development only, `@development-tools` and `file` are also useful.

### Arch Linux

```bash
sudo pacman -S --needed \
  base-devel webkit2gtk-4.1 gtk3 libayatana-appindicator \
  librsvg openssl patchelf rpm-tools
```

### Windows 10/11

1. Install the **Microsoft C++ Build Tools** with the *Desktop development with
   C++* workload. The MSVC linker is required by Rust.
2. Install **WebView2**. It ships with Windows 11 and current Windows 10 updates;
   the ZeroOS installer can also bootstrap it.
3. Install Rust with the `stable-x86_64-pc-windows-msvc` toolchain.
4. Install Node.js 20+.

Build from a **Developer PowerShell** or a shell where `cl.exe` is on `PATH`.

The NSIS installer is configured as a per-user install
(`installMode: currentUser`), so no administrator prompt is needed.

### macOS

1. Install Xcode Command Line Tools:
   ```bash
   xcode-select --install
   ```
2. Install Rust with both Apple targets for a universal build:
   ```bash
   rustup target add aarch64-apple-darwin x86_64-apple-darwin
   ```
3. Install Node.js 20+.

The release workflow builds `--target universal-apple-darwin`, producing one DMG
for Intel and Apple Silicon.

## Development

```bash
npm run dev
```

This starts Tauri in development mode and opens the ZeroOS window. The frontend
also has a browser preview fallback, so `src/index.html` can be served by a local
static server for layout work. In a browser, launching opens the official URL in
a new tab and settings are session-only.

Useful checks:

```bash
cd src-tauri && cargo check
cd src-tauri && cargo test
npm run test:ui
./scripts/check.sh
```

## Release builds

Build for the current operating system:

```bash
npm run build
```

Linux packages:

```bash
npm run build:linux
# equivalent to:
# npm run tauri -- build --bundles deb,rpm,appimage
```

Artifacts are written under:

```text
src-tauri/target/release/bundle/
├── appimage/
├── deb/
├── rpm/
├── dmg/        (macOS)
├── macos/
└── nsis/       (Windows)
```

The Tauri build also creates updater artifacts because
`bundle.createUpdaterArtifacts` is `true`:

- `.sig` files for every updater bundle
- `*.AppImage` plus `*.AppImage.sig` on Linux
- `*.app.tar.gz` and signature on macOS
- NSIS `setup.exe` and signature on Windows

Keep the `.sig` files. The release workflow uploads them and builds `latest.json`
from them.

## Update signing

The updater public key is embedded in `src-tauri/tauri.conf.json` under
`plugins.updater.pubkey`. Releases must be signed with the matching private key.

The original MomOS release used the existing signing key at
`~/.tauri/momos.key`. Continue using that same matching private key (or store
it under `~/.tauri/zeroos.key`); renaming the project does not rotate the key. **Never commit the private key.** The `.gitignore` excludes
`*.key`.

### Add the key to GitHub

```bash
gh secret set TAURI_SIGNING_PRIVATE_KEY < ~/.tauri/zeroos.key
```

If the key has a password:

```bash
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --body 'your-password'
```

If the key has an empty password, leave `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
unset. The workflow passes it through as an empty environment variable.

### Generate a new key

```bash
npm run tauri -- signer generate -w ~/.tauri/zeroos.key
```

Then copy the contents of `~/.tauri/zeroos.key.pub` into
`plugins.updater.pubkey` in `tauri.conf.json`. All existing installs will reject
updates signed with the new key, so only rotate the key deliberately.

## Release process

1. Bump the version in all three places (they must match):
   - `package.json`
   - `src-tauri/Cargo.toml`
   - `src-tauri/tauri.conf.json`
2. Update `src-tauri/Cargo.lock` by building once:
   ```bash
   cd src-tauri && cargo check
   ```
3. Commit the version bump.
4. Tag and push:
   ```bash
   git tag v1.0.1
   git push origin v1.0.1
   ```
5. The `Release` workflow builds Linux, Windows, and macOS bundles, uploads them
   to a **draft** GitHub release, and attaches `latest.json` plus signatures.
6. Open the draft release, verify every platform is present, then publish it.
   The updater endpoint is:
   ```text
   https://github.com/vedaprakashkamaraj/zeroos/releases/latest/download/latest.json
   ```
   Draft releases are not visible at `releases/latest`, so auto-updates go live
   only after publishing.

The workflow can also be started manually from **Actions → Release → Run
workflow**. In that case the version in the source files determines the tag
(`v__VERSION__`).

### Verify a release

Before publishing, confirm that:

- `latest.json` exists and contains entries for Windows, Linux, and both macOS
  architectures.
- Every entry has a non-empty `signature`.
- The `url` fields point at assets in the same release.
- The `.sig` files are present next to each updater bundle.

After publishing, install the previous version and use **Settings → Check for
updates** to verify the full download-and-restart flow.

### Version and repository changes

The updater endpoint is hard-coded to
`vedaprakashkamaraj/zeroos`. If the repository is renamed or moved, update
`plugins.updater.endpoints` in `src-tauri/tauri.conf.json` before the next
release. The rebrand changes the app identifier to `com.zeroos.launcher`. Existing
MomOS settings and autostart entries are not automatically migrated. Verify
upgrade behavior before releasing the renamed installer.

## CI

`.github/workflows/ci.yml` runs on pushes and pull requests:

- Rust formatting (`cargo fmt --check`)
- Clippy with warnings denied
- Rust unit tests
- Headless UI tests in Chromium
- `cargo check --all-targets` on Linux, Windows, and macOS runners

`.github/workflows/release.yml` runs on `v*` tags and manual dispatch. It uses
`tauri-apps/tauri-action@v1` with the signing secrets above.

## Troubleshooting

### `webkit2gtk-4.1` not found

Install the 4.1 development package. Tauri 2 does not build against the older 4.0
API.

### AppImage build fails with a missing `patchelf`

Install `patchelf`. This host does not include it by default.

### The window does not appear on Wayland

ZeroOS sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` on Linux at startup because
WebKitGTK's DMA-BUF renderer can abort with a Wayland protocol error on some GPU
and compositor combinations. The shared-memory fallback is plenty for this UI.

If you need to test the DMA-BUF renderer, set the variable to `0` yourself; ZeroOS
will not override an existing value:

```bash
WEBKIT_DISABLE_DMABUF_RENDERER=0 ./ZeroOS_*_amd64.AppImage
```

On systems where the Wayland backend still fails, forcing XWayland is a
workaround:

```bash
GDK_BACKEND=x11 ./ZeroOS_*_amd64.AppImage
```

### `rpmbuild` not found

Install the `rpm` package (Ubuntu/Debian) or `rpm-build` (Fedora). Without it,
request only the targets you have tooling for:

```bash
npm run tauri -- build --bundles deb,appimage
```

### Release job cannot find the signing key

Confirm both repository secrets exist and that the private key matches the
public key in `tauri.conf.json`. A mismatched key fails signature verification
during the build.

### Updates are not offered

- The GitHub release must be published, not draft.
- The release tag must match the version in the built app.
- The new version must be greater than the installed version.
- The installed Linux build must be the AppImage.
