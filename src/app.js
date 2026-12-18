import { invoke, listen, isNative } from "./js/bridge.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const tiles = $$(".tile");
const grid = $("#tile-grid");

const els = {
  clock: $("#clock"),
  greeting: $("#greeting"),
  settingsButton: $("#settings-button"),
  settings: $("#settings"),
  settingsScrim: $("#settings-scrim"),
  settingsClose: $("#settings-close"),
  toggleFullscreen: $("#toggle-fullscreen"),
  toggleAutostart: $("#toggle-autostart"),
  version: $("#version"),
  checkUpdates: $("#check-updates"),
  updateBanner: $("#update-banner"),
  updateBannerInstall: $("#update-banner-install"),
  updateBannerLater: $("#update-banner-later"),
  updateScrim: $("#update-scrim"),
  updateModal: $("#update-modal"),
  updateTitle: $("#update-title"),
  updateLead: $("#update-lead"),
  updateNotes: $("[data-update-notes]"),
  updateReassure: $("#update-reassure"),
  updateProgress: $("#update-progress"),
  updateProgressBar: $("#update-progress-bar"),
  updateProgressLabel: $("#update-progress-label"),
  updateCancel: $("#update-cancel"),
  updateInstall: $("#update-install"),
  launch: $("#launch"),
  launchLogo: $("#launch-logo"),
  launchName: $("#launch-name"),
  toast: $("#toast"),
};

const state = {
  index: 0,
  overlay: null,
  lastFocus: null,
  settings: { startFullscreen: true, launchAtStartup: false },
  autostart: false,
  fullscreen: true,
  fullscreenBusy: false,
  version: "1.0.0",
  launching: false,
  update: null,
  updatePending: false,
  bannerDismissed: false,
  installing: false,
  installed: false,
  toggleAutostartBusy: false,
  toastTimer: 0,
};

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const motion = () => (prefersReducedMotion.matches ? "auto" : "smooth");

let settingsCloseTimer = 0;
let updateCloseTimer = 0;

/* ---------------- Clock and greeting ---------------- */

const clockFormat = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

function greetingForHour(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function updateClock() {
  const now = new Date();
  els.clock.textContent = clockFormat.format(now);
  els.clock.dateTime = now.toISOString();
  els.greeting.textContent = greetingForHour(now.getHours());
}

function scheduleClock() {
  const now = new Date();
  const delay = 60_000 - now.getSeconds() * 1_000 - now.getMilliseconds();
  window.setTimeout(() => {
    updateClock();
    scheduleClock();
  }, Math.max(1_000, delay));
}

/* ---------------- Focus and navigation ---------------- */

function focusTile(index, { scroll = true, focus = true } = {}) {
  const count = tiles.length;
  if (!count) return;
  const next = ((index % count) + count) % count;
  state.index = next;

  tiles.forEach((tile, i) => {
    const active = i === next;
    tile.classList.toggle("is-focused", active);
    tile.tabIndex = active ? 0 : -1;
  });

  const tile = tiles[next];
  if (focus) tile.focus({ preventScroll: true });
  if (scroll) ensureVisible(tile);
}

function ensureVisible(tile, behavior = motion()) {
  if (!grid || grid.scrollWidth <= grid.clientWidth + 4) return;
  const tileRect = tile.getBoundingClientRect();
  const gridRect = grid.getBoundingClientRect();
  const target =
    grid.scrollLeft +
    (tileRect.left - gridRect.left) -
    (gridRect.width - tileRect.width) / 2;
  grid.scrollTo({ left: Math.max(0, target), behavior });
}

function moveFocus(delta) {
  if (state.launching) return;
  focusTile(state.index + delta);
}

function restoreFocus() {
  const target = state.lastFocus;
  if (target && document.contains(target) && target.offsetParent !== null) {
    target.focus({ preventScroll: true });
    if (document.activeElement === target) return;
  }
  focusTile(state.index, { scroll: false });
}

/* ---------------- Overlays ---------------- */

function setSettingsOpen(open) {
  window.clearTimeout(settingsCloseTimer);
  if (open) {
    els.settings.hidden = false;
    els.settingsScrim.hidden = false;
    requestAnimationFrame(() => {
      els.settings.classList.add("is-open");
      els.settingsScrim.classList.add("is-open");
    });
  } else {
    els.settings.classList.remove("is-open");
    els.settingsScrim.classList.remove("is-open");
    settingsCloseTimer = window.setTimeout(() => {
      els.settings.hidden = true;
      els.settingsScrim.hidden = true;
    }, prefersReducedMotion.matches ? 0 : 240);
  }
}

function openSettings() {
  if (state.overlay || state.launching) return;
  state.lastFocus = document.activeElement;
  state.overlay = "settings";
  setSettingsOpen(true);
  els.settingsClose.focus({ preventScroll: true });
}

function closeSettings({ restore = true, immediate = false } = {}) {
  if (state.overlay !== "settings") return;
  window.clearTimeout(settingsCloseTimer);
  state.overlay = null;
  els.settings.classList.remove("is-open");
  els.settingsScrim.classList.remove("is-open");
  if (immediate || prefersReducedMotion.matches) {
    els.settings.hidden = true;
    els.settingsScrim.hidden = true;
  } else {
    settingsCloseTimer = window.setTimeout(() => {
      els.settings.hidden = true;
      els.settingsScrim.hidden = true;
    }, 240);
  }
  if (restore) restoreFocus();
}

function setUpdateOpen(open) {
  window.clearTimeout(updateCloseTimer);
  if (open) {
    els.updateScrim.hidden = false;
    els.updateModal.hidden = false;
    requestAnimationFrame(() => {
      els.updateModal.classList.add("is-open");
      els.updateScrim.classList.add("is-open");
    });
  } else {
    els.updateModal.classList.remove("is-open");
    els.updateScrim.classList.remove("is-open");
    updateCloseTimer = window.setTimeout(() => {
      els.updateModal.hidden = true;
      els.updateScrim.hidden = true;
    }, prefersReducedMotion.matches ? 0 : 220);
  }
}

function resetUpdateModal() {
  state.installed = false;
  state.installing = false;
  els.updateTitle.textContent = "Update available";
  els.updateLead.innerHTML = 'ZeroOS <span data-update-version></span> is ready to install.';
  els.updateReassure.textContent =
    "Your settings stay exactly as they are. You choose when to restart.";
  els.updateNotes.hidden = true;
  els.updateNotes.textContent = "";
  els.updateProgress.hidden = true;
  els.updateProgressBar.style.width = "0%";
  els.updateProgressLabel.textContent = "Starting…";
  els.updateCancel.textContent = "Not now";
  els.updateCancel.disabled = false;
  els.updateInstall.textContent = "Install update";
  els.updateInstall.disabled = false;
  els.updateModal.removeAttribute("aria-busy");
}

function setUpdateTexts(info) {
  if (!info) return;
  $$("[data-update-version]").forEach((node) => {
    node.textContent = info.version || "";
  });
  if (info.notes && info.notes.trim()) {
    els.updateNotes.textContent = info.notes.trim().slice(0, 4_000);
    els.updateNotes.hidden = false;
  } else {
    els.updateNotes.textContent = "";
    els.updateNotes.hidden = true;
  }
}

function openUpdateModal(info) {
  if (!info) return;
  state.update = info;
  state.updatePending = false;
  els.updateBanner.hidden = true;

  if (state.overlay === "settings") {
    state.lastFocus = els.settingsButton;
    closeSettings({ restore: false, immediate: true });
  } else if (els.updateBanner.contains(document.activeElement)) {
    state.lastFocus = tiles[state.index] || els.settingsButton;
  } else {
    state.lastFocus = document.activeElement;
  }
  if (state.overlay) return;

  state.overlay = "update";
  resetUpdateModal();
  setUpdateTexts(info);
  setUpdateOpen(true);
  window.setTimeout(() => {
    els.updateInstall.focus({ preventScroll: true });
  }, 40);
}

function closeUpdateModal() {
  if (state.overlay !== "update" || state.installing) return;
  window.clearTimeout(updateCloseTimer);
  state.overlay = null;
  setUpdateOpen(false);
  restoreFocus();
}

function showUpdateBanner(info) {
  if (!info || state.installed) return;
  state.update = info;
  setUpdateTexts(info);

  if (document.hidden) {
    state.updatePending = true;
    return;
  }
  state.updatePending = false;
  if (state.bannerDismissed || state.overlay === "update") return;
  els.updateBanner.hidden = false;
}

/* ---------------- Toasts ---------------- */

function errorText(error) {
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error.message === "string" && error.message.trim()) {
    return error.message;
  }
  return "Please try again.";
}

function showToast(message, isError = false) {
  window.clearTimeout(state.toastTimer);
  els.toast.textContent = message;
  els.toast.classList.toggle("toast--error", isError);
  els.toast.hidden = false;
  state.toastTimer = window.setTimeout(() => {
    els.toast.hidden = true;
  }, 4_200);
}

/* ---------------- Settings ---------------- */

function syncSettingsUI() {
  const fullscreen = Boolean(state.settings.startFullscreen);
  els.toggleFullscreen.setAttribute("aria-checked", String(fullscreen));
  els.toggleAutostart.setAttribute("aria-checked", String(Boolean(state.autostart)));
  els.version.textContent = state.version;
  state.fullscreen = fullscreen;
}

function applyPayload(payload) {
  if (!payload) return;
  if (payload.settings) {
    state.settings = { ...state.settings, ...payload.settings };
  }
  if (typeof payload.autostart === "boolean") {
    state.autostart = payload.autostart;
    state.settings.launchAtStartup = payload.autostart;
  }
  if (payload.version) state.version = payload.version;
  syncSettingsUI();
}

async function setFullscreen(enabled) {
  if (state.fullscreenBusy) return;
  if (!isNative) {
    state.settings.startFullscreen = Boolean(enabled);
    syncSettingsUI();
    return;
  }

  state.fullscreenBusy = true;
  try {
    const payload = await invoke("set_start_fullscreen", { enabled: Boolean(enabled) });
    applyPayload(payload);
  } catch (error) {
    showToast(errorText(error), true);
  } finally {
    state.fullscreenBusy = false;
  }
}

async function toggleAutostart() {
  if (state.toggleAutostartBusy) return;
  const next = els.toggleAutostart.getAttribute("aria-checked") !== "true";
  state.toggleAutostartBusy = true;
  els.toggleAutostart.disabled = true;
  try {
    const payload = await invoke("set_launch_at_startup", { enabled: next });
    applyPayload(payload);
  } catch (error) {
    showToast(errorText(error), true);
  } finally {
    state.toggleAutostartBusy = false;
    els.toggleAutostart.disabled = false;
  }
}

async function checkForUpdates() {
  if (els.checkUpdates.disabled) return;
  if (!isNative) {
    showToast("Update checks are available in the desktop app.");
    return;
  }

  els.checkUpdates.disabled = true;
  const original = els.checkUpdates.textContent;
  els.checkUpdates.textContent = "Checking…";
  try {
    const info = await invoke("check_for_update");
    if (info) {
      openUpdateModal(info);
    } else {
      showToast("ZeroOS is up to date.");
    }
  } catch (error) {
    console.warn("Update check failed:", error);
    showToast("Couldn’t check for updates. Please try again.", true);
  } finally {
    els.checkUpdates.disabled = false;
    els.checkUpdates.textContent = original;
  }
}

/* ---------------- Updates ---------------- */

function formatMegabytes(bytes) {
  return `${(Math.max(0, bytes) / 1_048_576).toFixed(1)} MB`;
}

async function installUpdate() {
  if (state.installed) {
    restartApp();
    return;
  }
  if (state.installing) return;

  state.installing = true;
  els.updateProgress.hidden = false;
  els.updateProgressBar.style.width = "0%";
  els.updateProgressLabel.textContent = "Starting…";
  els.updateCancel.disabled = true;
  els.updateInstall.disabled = true;
  els.updateInstall.textContent = "Installing…";
  els.updateModal.setAttribute("aria-busy", "true");

  try {
    await invoke("install_update");
    markInstalled();
  } catch (error) {
    state.installing = false;
    els.updateModal.removeAttribute("aria-busy");
    els.updateCancel.disabled = false;
    els.updateInstall.disabled = false;
    els.updateInstall.textContent = "Install update";
    els.updateProgress.hidden = true;
    showToast(errorText(error), true);
  }
}

function onUpdateProgress(progress) {
  if (!progress || !state.installing) return;
  const downloaded = Number(progress.downloaded) || 0;
  const total = Number(progress.total) || 0;

  if (total > 0) {
    const percent = Math.min(100, Math.max(0, (downloaded / total) * 100));
    els.updateProgressBar.style.width = `${percent.toFixed(1)}%`;
    els.updateProgressLabel.textContent = `Downloading… ${formatMegabytes(
      downloaded,
    )} of ${formatMegabytes(total)}`;
  } else {
    els.updateProgressBar.style.width = "30%";
    els.updateProgressLabel.textContent = `Downloading… ${formatMegabytes(downloaded)}`;
  }
}

function markInstalled() {
  if (state.installed) return;
  state.installed = true;
  state.installing = false;
  els.updateModal.removeAttribute("aria-busy");
  els.updateProgress.hidden = false;
  els.updateProgressBar.style.width = "100%";
  els.updateProgressLabel.textContent = "Installed. Restart when you’re ready.";
  els.updateTitle.textContent = "Update installed";
  els.updateLead.textContent = `ZeroOS ${state.update?.version || ""} is ready.`;
  els.updateReassure.textContent =
    "Restart now, or later. Your settings and your place are safe.";
  els.updateNotes.hidden = true;
  els.updateCancel.textContent = "Later";
  els.updateCancel.disabled = false;
  els.updateInstall.textContent = "Restart now";
  els.updateInstall.disabled = false;
  els.updateInstall.focus({ preventScroll: true });
}

async function restartApp() {
  els.updateInstall.disabled = true;
  els.updateInstall.textContent = "Restarting…";
  try {
    await invoke("restart_app");
  } catch (error) {
    els.updateInstall.disabled = false;
    els.updateInstall.textContent = "Restart now";
    showToast("Couldn’t restart ZeroOS. Please close and open it again.", true);
  }
}

/* ---------------- Launching an app ---------------- */

function launchTile(tile) {
  if (!tile || state.launching || state.overlay) return;
  state.launching = true;

  const appName = tile.dataset.name || "your app";
  els.launchLogo.src = tile.dataset.logo || "";
  els.launchLogo.alt = "";
  els.launchName.textContent = appName;
  els.launch.hidden = false;

  const started = performance.now();
  invoke("launch_app", { appId: tile.dataset.app })
    .catch((error) => {
      console.warn("Launch failed:", error);
      showToast(`${appName} didn’t open. Please try again.`, true);
    })
    .finally(() => {
      const remaining = Math.max(0, 900 - (performance.now() - started));
      window.setTimeout(() => {
        els.launch.hidden = true;
        state.launching = false;
        if (document.hasFocus() && !state.overlay) {
          focusTile(state.index, { scroll: false });
        }
      }, remaining);
    });
}

/* ---------------- Focus trap and back ---------------- */

function overlayRoot() {
  if (state.overlay === "settings") return els.settings;
  if (state.overlay === "update") return els.updateModal;
  return null;
}

function trapFocus(event, root) {
  const focusable = $$(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    root,
  ).filter((node) => !node.hidden && node.offsetParent !== null);

  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
}

function hideLaunchCurtain() {
  if (!state.launching) return;
  els.launch.hidden = true;
  state.launching = false;
}

function back() {
  if (state.overlay === "update") {
    closeUpdateModal();
    return;
  }
  if (state.overlay === "settings") {
    closeSettings();
    return;
  }
  if (state.launching) {
    hideLaunchCurtain();
    return;
  }
  if (state.fullscreen) {
    setFullscreen(false);
  }
}

/* ---------------- Keyboard ---------------- */

function handleKeydown(event) {
  const root = overlayRoot();

  if (root) {
    if (event.key === "Escape") {
      event.preventDefault();
      back();
      return;
    }
    if (event.key === "Tab") {
      trapFocus(event, root);
      return;
    }
    return;
  }

  if (state.launching) {
    if (event.key === "Escape") {
      event.preventDefault();
      hideLaunchCurtain();
    }
    return;
  }

  switch (event.key) {
    case "ArrowLeft":
    case "ArrowUp":
      event.preventDefault();
      moveFocus(-1);
      break;
    case "ArrowRight":
    case "ArrowDown":
      event.preventDefault();
      moveFocus(1);
      break;
    case "Home":
      event.preventDefault();
      focusTile(0);
      break;
    case "End":
      event.preventDefault();
      focusTile(tiles.length - 1);
      break;
    case "Escape":
      event.preventDefault();
      back();
      break;
    case "F11":
      event.preventDefault();
      setFullscreen(!state.fullscreen);
      break;
    case "s":
    case "S":
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        openSettings();
      }
      break;
    default:
      break;
  }
}

/* ---------------- Gamepad ---------------- */

const gamepad = {
  raf: 0,
  started: false,
  lastPoll: 0,
  heldDirection: null,
  nextRepeat: 0,
  previousButtons: new Set(),
  announced: false,
};

function readGamepadDirection(pad) {
  const buttons = pad.buttons;
  const pressed = (index) => Boolean(buttons[index]?.pressed);

  if (pressed(14)) return "left";
  if (pressed(15)) return "right";
  if (pressed(12)) return "left";
  if (pressed(13)) return "right";

  const x = pad.axes[0] || 0;
  const y = pad.axes[1] || 0;
  const deadzone = 0.55;

  if (Math.abs(x) > Math.abs(y) && Math.abs(x) > deadzone) {
    return x > 0 ? "right" : "left";
  }
  if (Math.abs(y) > deadzone) {
    return y > 0 ? "right" : "left";
  }
  return null;
}

function gamepadJustPressed(pad, index) {
  const isDown = Boolean(pad.buttons[index]?.pressed);
  return isDown && !gamepad.previousButtons.has(index);
}

function activateFocusedControl() {
  const root = overlayRoot();
  if (root) {
    if (root.contains(document.activeElement) && document.activeElement.tagName === "BUTTON") {
      document.activeElement.click();
    } else {
      const first = $("button:not([disabled])", root);
      first?.focus();
    }
    return;
  }
  launchTile(tiles[state.index]);
}

function pollGamepad(time) {
  if (!gamepad.started) return;
  gamepad.raf = requestAnimationFrame(pollGamepad);

  if (time - gamepad.lastPoll < 45) return;
  gamepad.lastPoll = time;

  const pads = navigator.getGamepads?.() || [];
  const pad = [...pads].find((candidate) => candidate && candidate.connected);
  if (!pad) {
    stopGamepad();
    return;
  }

  const direction = readGamepadDirection(pad);
  if (direction) {
    if (direction !== gamepad.heldDirection) {
      moveFocus(direction === "left" ? -1 : 1);
      gamepad.heldDirection = direction;
      gamepad.nextRepeat = time + 380;
    } else if (time >= gamepad.nextRepeat) {
      moveFocus(direction === "left" ? -1 : 1);
      gamepad.nextRepeat = time + 150;
    }
  } else {
    gamepad.heldDirection = null;
  }

  if (gamepadJustPressed(pad, 0)) activateFocusedControl();
  if (gamepadJustPressed(pad, 1)) back();
  if (gamepadJustPressed(pad, 9)) {
    if (state.overlay === "settings") closeSettings();
    else openSettings();
  }

  gamepad.previousButtons = new Set(
    pad.buttons.map((button, index) => (button.pressed ? index : -1)).filter((index) => index >= 0),
  );
}

function startGamepad() {
  if (gamepad.started || !navigator.getGamepads) return;
  gamepad.started = true;
  gamepad.lastPoll = 0;
  gamepad.previousButtons = new Set();
  gamepad.raf = requestAnimationFrame(pollGamepad);
  if (!gamepad.announced) {
    gamepad.announced = true;
    showToast("Controller connected.");
  }
}

function stopGamepad() {
  gamepad.started = false;
  gamepad.heldDirection = null;
  cancelAnimationFrame(gamepad.raf);
}

function checkForExistingGamepad() {
  if (!navigator.getGamepads) return;
  const pads = navigator.getGamepads();
  if (pads && [...pads].some((pad) => pad && pad.connected)) {
    // A pad that was already connected when ZeroOS opened may not fire an event.
    gamepad.announced = true;
    startGamepad();
  }
}

/* ---------------- Backend events ---------------- */

async function bindBackendEvents() {
  try {
    await listen("zeroos:update-available", (event) => showUpdateBanner(event.payload));
    await listen("zeroos:update-progress", (event) => onUpdateProgress(event.payload));
    await listen("zeroos:update-installed", () => markInstalled());
    await listen("zeroos:settings-changed", (event) => applyPayload(event.payload));
    await listen("zeroos:fullscreen-changed", (event) => {
      state.settings.startFullscreen = Boolean(event.payload);
      syncSettingsUI();
    });
  } catch (error) {
    console.warn("Could not subscribe to backend events:", error);
  }
}

/* ---------------- Startup ---------------- */

function bindStaticEvents() {
  tiles.forEach((tile, index) => {
    tile.addEventListener("click", () => {
      focusTile(index, { scroll: false, focus: false });
      launchTile(tile);
    });
  });

  els.settingsButton.addEventListener("click", openSettings);
  els.settingsClose.addEventListener("click", () => closeSettings());
  els.settingsScrim.addEventListener("click", () => closeSettings());

  els.toggleFullscreen.addEventListener("click", () => {
    const next = els.toggleFullscreen.getAttribute("aria-checked") !== "true";
    setFullscreen(next);
  });
  els.toggleAutostart.addEventListener("click", toggleAutostart);
  els.checkUpdates.addEventListener("click", checkForUpdates);

  els.updateBannerInstall.addEventListener("click", () => openUpdateModal(state.update));
  els.updateBannerLater.addEventListener("click", () => {
    state.bannerDismissed = true;
    els.updateBanner.hidden = true;
  });

  els.updateCancel.addEventListener("click", closeUpdateModal);
  els.updateInstall.addEventListener("click", installUpdate);
  els.updateScrim.addEventListener("click", closeUpdateModal);

  document.addEventListener("keydown", handleKeydown);
  document.addEventListener("contextmenu", (event) => event.preventDefault());

  window.addEventListener("gamepadconnected", () => startGamepad());
  window.addEventListener("gamepaddisconnected", () => {
    const anyConnected = [...(navigator.getGamepads?.() || [])].some(
      (pad) => pad && pad.connected,
    );
    if (!anyConnected) stopGamepad();
  });

  window.addEventListener("resize", () => {
    ensureVisible(tiles[state.index], "auto");
  });

  window.addEventListener("focus", () => {
    updateClock();
    if (!state.overlay && !state.launching) {
      if (!document.activeElement || document.activeElement === document.body) {
        focusTile(state.index, { scroll: false });
      }
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    updateClock();
    if (state.updatePending && state.update && !state.bannerDismissed && !state.installed) {
      state.updatePending = false;
      showUpdateBanner(state.update);
    }
  });
}

function reveal() {
  if (document.body.classList.contains("is-ready")) return;
  document.body.classList.add("is-ready");
  focusTile(state.index, { scroll: false });
}

async function init() {
  updateClock();
  scheduleClock();
  focusTile(0, { scroll: false, focus: false });
  bindStaticEvents();
  bindBackendEvents();

  try {
    const payload = await invoke("get_settings");
    applyPayload(payload);
  } catch (error) {
    console.warn("Could not load settings:", error);
  }

  requestAnimationFrame(reveal);
  window.setTimeout(reveal, 140);
  window.setTimeout(checkForExistingGamepad, 1_200);
}


init();
