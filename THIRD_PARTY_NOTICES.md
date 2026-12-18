# Third-party notices

ZeroOS is MIT-licensed. It bundles or depends on the following third-party works.

## Fonts

### Manrope

- File: `src/assets/fonts/manrope-latin.woff2`
- Copyright 2018 The Manrope Project Authors
- License: SIL Open Font License 1.1
- Source: <https://github.com/googlefonts/manrope>
- Full license: [licenses/OFL-1.1.txt](licenses/OFL-1.1.txt)

## Brand logos and names

The Netflix, Prime Video, JioHotstar, ZEE5, and YouTube names and logos are
trademarks or registered trademarks of their respective owners. ZeroOS uses them
only to identify the service that a tile opens. ZeroOS is not affiliated with,
endorsed by, or sponsored by any of these companies.

- **Netflix** and **YouTube** icon paths: [Simple Icons](https://simpleicons.org/),
  released under CC0 1.0 Universal. Trademark rights are not granted by CC0.
- **Prime Video**, **ZEE5**, and **JioHotstar** logo files: sourced from
  [Wikimedia Commons](https://commons.wikimedia.org/). Each file remains subject
  to the license stated on its Wikimedia Commons file page. Logos made only of
  text and simple shapes may be below the threshold of copyright originality in
  some jurisdictions, but trademark rights still apply.

If you are a rights holder and want an asset changed or removed, open an issue
in this repository.

## Rust crates

Direct dependencies from `src-tauri/Cargo.toml`:

| Crate | License |
| --- | --- |
| `tauri` | MIT OR Apache-2.0 |
| `tauri-build` | MIT OR Apache-2.0 |
| `tauri-plugin-autostart` | MIT OR Apache-2.0 |
| `tauri-plugin-single-instance` | MIT OR Apache-2.0 |
| `tauri-plugin-updater` | MIT OR Apache-2.0 |
| `serde` | MIT OR Apache-2.0 |
| `serde_json` | MIT OR Apache-2.0 |
| `open` | MIT |
| `tokio` | MIT |

Transitive crates are pinned in `src-tauri/Cargo.lock`. Their license texts are
available from their respective crates and repositories. Common transitive
licenses include MIT, Apache-2.0, BSD-3-Clause, ISC, MPL-2.0, and Unicode-3.0.

To generate a complete machine-readable report:

```bash
cargo install cargo-about
cargo about generate about.hbs
```

or inspect individual entries with:

```bash
cargo metadata --format-version 1
```

## Tauri and platform runtimes

- **Tauri** — MIT OR Apache-2.0, <https://tauri.app>
- **WebView2** (Windows) — Microsoft distribution terms; installed or
  bootstrapped by the Windows installer.
- **WebKitGTK** (Linux) — LGPL-2.1-or-later and other free software licenses,
  provided by the operating system.
- **WKWebView** (macOS) — part of the operating system.

ZeroOS does not redistribute these platform webviews; it uses the copy supplied
by the operating system.

## Development and test tooling

These are used to build or test ZeroOS and are not part of the runtime UI:

- **Node.js** — MIT-style license, <https://nodejs.org>
- **Tauri CLI** (`@tauri-apps/cli`) — MIT OR Apache-2.0
- **Playwright** — Apache-2.0
- **GitHub Actions** runners and actions used in `.github/workflows/` — under
  their respective licenses and terms.

## Streaming content

ZeroOS contains no video content, catalogs, subtitles, DRM keys, or service
accounts. All playback happens on the service's official website or in the
service's own application under that service's terms.
