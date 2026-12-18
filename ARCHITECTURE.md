# Architecture

ZeroOS is a small Tauri 2 desktop app: one native window, one webview, one Rust
process, and two preferences. The frontend is deliberately dependency-free; the
backend is the only code that can open a URL or touch the updater.

```text
┌──────────────────────────────────────────────────────────────┐
│ Tauri window (main)                                          │
│                                                              │
│  src/index.html + styles.css + app.js                        │
│    ├── five tiles, focus model, keyboard/gamepad navigation   │
│    ├── settings sheet and update dialog                       │
│    └── src/js/bridge.js ── invoke/listen ──┐                  │
│                                            │                  │
│  Rust backend (src-tauri/src)              │                  │
│    ├── apps.rs       allow-listed catalog  │                  │
│    ├── launch.rs     OS URL opener         │                  │
│    ├── config.rs     settings JSON         │                  │
│    ├── updates.rs    signed updater        │                  │
│    └── lib.rs        commands + lifecycle  │                  │
└──────────────────────────────────────────────────────────────┘
```

## Process and window lifecycle

`src-tauri/src/lib.rs` builds the Tauri app:

1. The single-instance plugin is registered first. A second launch unminimises,
   shows, and focuses the existing `main` window.
2. The autostart and updater plugins are registered.
3. `setup` loads settings, reconciles the autostart flag with the OS, applies
   full-screen, and only then shows and focuses the window. Starting hidden
   avoids a flash of an unfocused or non-full-screen window.
4. `AppState` is registered and the background update check starts.
5. On close, the current full-screen state is written back to settings so the
   next launch remembers it.
6. On macOS, a dock reopen shows and focuses the existing window.

The window is declared in `src-tauri/tauri.conf.json` at 1200×760 with an
880×560 minimum. It starts hidden, has no transparency or decorations changes,
and uses the dark background colour `#07080C`.

## Modules

### `apps.rs` — the catalog

The five services are `const` entries with an ID, display name, and exact HTTPS
URL. There is no dynamic registry, remote config, or URL supplied by the
frontend. `find(id)` is an exact string match.

### `launch.rs` — opening a service

```rust
pub fn launch_with(opener: &dyn UrlOpener, app_id: &str) -> Result<String, String>
```

The function validates the ID, looks up the fixed URL, and calls
`SystemOpener`, which uses `open::that_detached`. The trait allows unit tests to
assert the exact URL without launching a browser. Unknown IDs are rejected before
the opener is touched.

Using the OS handler means ZeroOS inherits the user's default browser or installed
service app, including that browser's logins, extensions, and DRM support. ZeroOS
does not embed a webview for streaming, proxy video, or inspect page content.

### `config.rs` — two booleans

```json
{
  "startFullscreen": true,
  "launchAtStartup": false
}
```

`ZEROOS_CONFIG_DIR` overrides the directory for tests. Otherwise the path comes
from Tauri's `app_config_dir`, which keeps settings outside the install directory
and outside the updater's reach.

`load` treats missing, unreadable, and corrupt files as defaults. Unknown fields
are ignored so a newer release can add a field without breaking older ones.
`save` writes a temporary file in the same directory and renames it into place;
on Windows it falls back to remove + rename because rename-over-existing is not
available there.

### `updates.rs` — signed updates

`check` asks the Tauri updater plugin for a newer release and returns only
metadata:

```rust
UpdateInfo { version, current_version, notes }
```

`install` re-checks, downloads, verifies the signature through the plugin, and
emits download progress fields (`downloaded`, `total`). It emits
`zeroos:update-installed` when the installation is staged. It never restarts the
app.

`spawn_auto_check` waits 20 seconds after launch, checks quietly, and repeats
every six hours. A version is announced at most once per process through
`AppState::notified_version`. The function does not focus a window and does not
download anything.

### `lib.rs` — commands

| Command | Purpose |
| --- | --- |
| `get_settings` | Settings, app version, and the OS's actual autostart state |
| `set_start_fullscreen` | Apply full-screen, persist the choice, emit an event |
| `set_launch_at_startup` | Enable/disable the OS login item and persist |
| `launch_app` | Validate an ID and open the official URL |
| `check_for_update` | Return update metadata or `null` |
| `install_update` | Download and stage a signed update (single-flight guard) |
| `restart_app` | Restart only when the user asks |
| `quit_app` | Exit cleanly |

`SettingsPayload` is camelCase so the frontend can use `payload.settings`
directly.

## Frontend

`src/index.html` contains the complete dashboard, settings sheet, update
banner/dialog, toast, and launch curtain. There is no framework, bundler, or
runtime npm dependency.

### `src/js/bridge.js`

Wraps `window.__TAURI__.core.invoke` and `window.__TAURI__.event.listen`. When
the page is opened in a normal browser for design work, it provides safe
fallbacks: launch opens the official URL in a new tab, settings are session-only,
and update checks report that they need the desktop app.

### `src/app.js`

- **Focus model:** one `.tile.is-focused` element and `state.index`. `focusTile`
  moves DOM focus and scrolls the tile into view. Arrow navigation is spatial
  enough for a horizontal row and wraps at the ends.
- **Overlays:** `state.overlay` is `null`, `"settings"`, or `"update"`. While an
  overlay is open, Escape closes it and Tab is trapped inside it. Focus is
  restored to the previously focused tile, with a visible-element fallback.
- **Launch curtain:** `state.launching` shows the service logo and name for at
  least 900 ms while the OS opens the URL. Escape dismisses it.
- **Settings:** reads and writes only through the backend. Switch state is
  mirrored in `aria-checked`; the UI is not the source of truth.
- **Updates:** the banner never steals focus. The modal shows version/notes,
  install progress, and a final **Restart now** action. Closing restores focus to
  a visible element rather than the now-hidden banner button.
- **Clock and greeting:** local time, updated on a timer; hidden on phones.
- **Gamepad:** polls `navigator.getGamepads()` only while a pad is connected.
  D-pad/stick moves focus; A/Cross launches; B/Circle goes back.
- **Accessibility:** visible focus ring, real buttons, `aria-checked` switches,
  labelled dialogs, live-region announcements for updates and toasts, and
  `prefers-reduced-motion` support.

### `src/styles.css`

A dark, high-contrast theme with large type and restrained motion. The tile grid
is five columns on wide screens. Below 940 px it becomes a horizontal flex row
with scroll snapping; below 620 px the clock and subtitle are hidden and tiles
stay at least 158 px wide. `minmax(0, 1fr)` and `min-width: 0` constraints prevent
grid children from expanding the page horizontally.

All fonts, logos, and icons are local under `src/assets/`. The Content Security
Policy in `tauri.conf.json` forbids remote scripts, styles, fonts, images, media,
frames, and form submissions. The only allowed connection is Tauri's IPC.

## Launch flow

```text
User presses Enter
  → app.js launchTile(tile)
  → invoke("launch_app", { appId: "netflix" })
  → Rust validates the ID against apps::APPS
  → open::that_detached("https://www.netflix.com")
  → OS default handler opens the browser/app
  → launch curtain clears after ~900 ms
```

If validation or the OS opener fails, the backend returns a contextual error and
the frontend shows *"<Service> didn't open. Please try again."* Raw backend
errors are logged to the console, not shown to the user.

## Update flow

```text
Launch + 20 s, then every 6 h
  → updater.check()
  → if newer: emit "zeroos:update-available" { version, notes }
  → frontend shows a quiet banner (focus unchanged)
  → user opens it and chooses Install update
  → invoke("install_update")
  → download + signature verification
  → emit "zeroos:update-progress" repeatedly
  → emit "zeroos:update-installed"
  → frontend offers "Restart now"
  → invoke("restart_app") only on user action
```

The update endpoint is the published GitHub release's `latest.json`. The public
key is embedded in `tauri.conf.json`; the private key never ships. Settings are
outside the bundle, so replacing the app does not touch them.

## Security decisions

- **Fixed catalog:** the frontend passes a small ID, never a URL.
- **No embedded streaming webview:** content runs in the user's normal browser or
  app, with its own sandbox and account security.
- **Restrictive CSP:** no remote code or assets.
- **Signed updates:** the updater plugin verifies the signature before install.
- **No credentials:** ZeroOS never asks for or stores streaming credentials.
- **Minimal capabilities:** the Tauri capability file grants only `core:default`.

## Performance decisions

- No frontend framework or bundler; one HTML file, one stylesheet, one module.
- Local WOFF2 font and SVG/PNG logos; no runtime network fetches.
- Background work is one updater check every six hours.
- Release profile uses LTO, single codegen unit, size optimisation, symbol
  stripping, and `panic = "abort"`.
- The webview is hidden until settings and full-screen are applied, avoiding
  wasted first paint.
- On Linux, `WEBKIT_DISABLE_DMABUF_RENDERER=1` is set before WebKit starts unless
  the user already provided a value. This avoids a WebKitGTK DMA-BUF failure on
  some Wayland/GPU setups; the shared-memory renderer is enough for a tile grid.
- Gamepad polling only runs while a controller is connected.
