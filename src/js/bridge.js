/**
 * Tiny bridge to the Rust backend.
 *
 * ZeroOS uses Tauri's global API so the frontend needs no bundler and no runtime
 * npm packages. When the page is opened in a normal browser for design review,
 * safe preview fallbacks keep the UI usable.
 */

const tauri = window.__TAURI__;
const nativeInvoke = tauri?.core?.invoke;
const nativeListen = tauri?.event?.listen;

export const isNative = typeof nativeInvoke === "function";

const previewSettings = {
  settings: { startFullscreen: false, launchAtStartup: false },
  version: "1.0.0",
  autostart: false,
};

const previewUrls = {
  netflix: "https://www.netflix.com",
  primevideo: "https://www.primevideo.com",
  jiohotstar: "https://www.jiohotstar.com",
  zee5: "https://www.zee5.com",
  youtube: "https://www.youtube.com",
};

async function previewInvoke(command, args = {}) {
  switch (command) {
    case "get_settings":
      return structuredClone(previewSettings);
    case "set_start_fullscreen":
      previewSettings.settings.startFullscreen = Boolean(args.enabled);
      return structuredClone(previewSettings);
    case "set_launch_at_startup":
      previewSettings.settings.launchAtStartup = Boolean(args.enabled);
      previewSettings.autostart = Boolean(args.enabled);
      return structuredClone(previewSettings);
    case "launch_app": {
      const url = previewUrls[args.appId];
      if (!url) throw new Error("Unknown application");
      window.open(url, "_blank", "noopener,noreferrer");
      return args.appId;
    }
    case "check_for_update":
      return null;
    case "install_update":
      throw new Error("Updates are only available in the desktop app.");
    default:
      return null;
  }
}

export function invoke(command, args) {
  if (nativeInvoke) return nativeInvoke(command, args);
  return previewInvoke(command, args);
}

export function listen(eventName, handler) {
  if (nativeListen) return nativeListen(eventName, handler);
  return Promise.resolve(() => {});
}
