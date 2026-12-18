#!/usr/bin/env node
/**
 * Headless UI tests for ZeroOS.
 *
 * Runs the real src/ frontend in Chromium with a mocked Tauri bridge, so no
 * desktop session (or real streaming account) is needed. Covers keyboard
 * navigation, launching, settings, updates, responsiveness, and accessibility.
 */

import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const src = path.join(root, "src");

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/favicon.ico") {
      response.writeHead(204).end();
      return;
    }
    const relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    const filePath = path.join(src, relative);
    if (!filePath.startsWith(src)) {
      response.writeHead(403).end();
      return;
    }
    const body = await readFile(filePath);
    response.writeHead(200, {
      "content-type": mime[path.extname(filePath)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    response.end(body);
  } catch {
    response.writeHead(404).end("not found");
  }
});

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

/** Mock Tauri API installed before any page script executes. */
function installMock() {
  const initial = {
    settings: { startFullscreen: true, launchAtStartup: false },
    version: "1.0.0",
    autostart: false,
  };
  const state = structuredClone(initial);
  const calls = [];
  const listeners = new Map();

  window.__ZEROOS_TEST__ = {
    calls,
    state,
    updateInfo: null,
    failLaunch: false,
    emit(name, payload) {
      for (const handler of listeners.get(name) || []) {
        handler({ event: name, payload });
      }
    },
  };

  window.__TAURI__ = {
    core: {
      async invoke(command, args = {}) {
        calls.push({ command, args });
        switch (command) {
          case "get_settings":
            return structuredClone(state);
          case "set_start_fullscreen":
            state.settings.startFullscreen = Boolean(args.enabled);
            return structuredClone(state);
          case "set_launch_at_startup":
            state.settings.launchAtStartup = Boolean(args.enabled);
            state.autostart = Boolean(args.enabled);
            return structuredClone(state);
          case "launch_app":
            if (window.__ZEROOS_TEST__.failLaunch) throw new Error("mock launch failure");
            return args.appId;
          case "check_for_update":
            return window.__ZEROOS_TEST__.updateInfo
              ? structuredClone(window.__ZEROOS_TEST__.updateInfo)
              : null;
          case "install_update":
            await new Promise((resolve) => setTimeout(resolve, 500));
            return null;
          case "restart_app":
          case "quit_app":
            return null;
          default:
            return null;
        }
      },
    },
    event: {
      async listen(name, handler) {
        listeners.set(name, [...(listeners.get(name) || []), handler]);
        return () => {};
      },
    },
  };
}

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error });
    console.log(`  ✗ ${name}`);
    console.log(`    ${String(error.message || error).replaceAll("\n", "\n    ")}`);
  }
}

async function newPage(browser, viewport, options = {}) {
  const context = await browser.newContext({
    viewport,
    reducedMotion: options.reducedMotion || "no-preference",
    locale: "en-US",
    timezoneId: "Asia/Kolkata",
  });
  const page = await context.newPage();
  const errors = [];

  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });

  await page.addInitScript(installMock);
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "load" });
  await page.waitForSelector("body.is-ready");
  await page.waitForFunction(() => window.__ZEROOS_TEST__.calls.some((c) => c.command === "get_settings"));
  return { context, page, errors };
}

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true });
  console.log(`ZeroOS UI tests — ${new Date().toISOString()}\n`);

  const { context, page, errors } = await newPage(browser, { width: 1600, height: 1000 });

  await test("renders all five services with a single visible focus", async () => {
    assertEqual(await page.locator(".tile").count(), 5, "tile count");
    assertEqual(
      await page.locator(".tile.is-focused").count(),
      1,
      "exactly one focused tile",
    );
    assertEqual(
      await page.evaluate(() => document.querySelector(".tile.is-focused")?.dataset.app),
      "netflix",
      "Netflix starts focused",
    );
    assertEqual(
      await page.evaluate(() => document.querySelectorAll('.tile[tabindex="0"]').length),
      1,
      "roving tabindex",
    );
  });

  await test("uses official names, labels, and local logos", async () => {
    const info = await page.evaluate(() =>
      [...document.querySelectorAll(".tile")].map((tile) => ({
        name: tile.dataset.name,
        label: tile.getAttribute("aria-label"),
        image: tile.querySelector("img")?.getAttribute("src"),
        complete: tile.querySelector("img")?.complete,
        width: tile.querySelector("img")?.naturalWidth,
      })),
    );
    assertEqual(info.map((item) => item.name).join("|"), "Netflix|Prime Video|JioHotstar|ZEE5|YouTube", "names");
    for (const item of info) {
      assert(item.label && item.label.startsWith("Open "), `missing accessible label for ${item.name}`);
      assert(item.image?.startsWith("assets/logos/"), `local logo missing for ${item.name}`);
      assert(item.complete && item.width > 0, `logo failed to load for ${item.name}`);
    }
  });

  await test("fits the 1600×1000 viewport with no page overflow", async () => {
    const metrics = await page.evaluate(() => ({
      viewport: [innerWidth, innerHeight],
      pageWidth: document.documentElement.scrollWidth,
      tileRects: [...document.querySelectorAll(".tile")].map((tile) => {
        const rect = tile.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      }),
    }));
    assert(metrics.pageWidth <= metrics.viewport[0] + 1, "page has horizontal overflow");
    for (const rect of metrics.tileRects) {
      assert(rect.left >= 0 && rect.right <= metrics.viewport[0], "tile outside horizontal viewport");
      assert(rect.top >= 0 && rect.bottom <= metrics.viewport[1], "tile outside vertical viewport");
    }
  });

  await test("keyboard arrows move focus and wrap", async () => {
    await page.keyboard.press("ArrowRight");
    assertEqual(
      await page.evaluate(() => document.querySelector(".tile.is-focused")?.dataset.app),
      "primevideo",
      "right moves to Prime Video",
    );
    await page.keyboard.press("End");
    assertEqual(
      await page.evaluate(() => document.querySelector(".tile.is-focused")?.dataset.app),
      "youtube",
      "End moves to YouTube",
    );
    await page.keyboard.press("ArrowRight");
    assertEqual(
      await page.evaluate(() => document.querySelector(".tile.is-focused")?.dataset.app),
      "netflix",
      "right wraps to Netflix",
    );
    await page.keyboard.press("ArrowLeft");
    assertEqual(
      await page.evaluate(() => document.querySelector(".tile.is-focused")?.dataset.app),
      "youtube",
      "left wraps to YouTube",
    );
    await page.keyboard.press("Home");
    assertEqual(
      await page.evaluate(() => document.querySelector(".tile.is-focused")?.dataset.app),
      "netflix",
      "Home returns to Netflix",
    );
  });

  await test("Enter launches the focused app through the backend", async () => {
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await page.waitForSelector("#launch:not([hidden])");
    assertEqual(
      await page.evaluate(() => window.__ZEROOS_TEST__.calls.filter((c) => c.command === "launch_app").at(-1)?.args.appId),
      "primevideo",
      "launch_app appId",
    );
    await page.waitForSelector("#launch", { state: "hidden", timeout: 3000 });
    await page.keyboard.press("Home");
  });

  await test("mouse click launches the clicked app", async () => {
    await page.click(".tile--youtube");
    await page.waitForSelector("#launch:not([hidden])");
    assertEqual(
      await page.evaluate(() => window.__ZEROOS_TEST__.calls.filter((c) => c.command === "launch_app").at(-1)?.args.appId),
      "youtube",
      "clicked YouTube",
    );
    await page.waitForSelector("#launch", { state: "hidden", timeout: 3000 });
  });

  let tileBeforeSettings = "";

  await test("Escape leaves fullscreen and is reflected in settings", async () => {
    await page.keyboard.press("Escape");
    await page.waitForFunction(() =>
      window.__ZEROOS_TEST__.calls.some(
        (c) => c.command === "set_start_fullscreen" && c.args.enabled === false,
      ),
    );
    tileBeforeSettings = await page.evaluate(
      () => document.querySelector(".tile.is-focused")?.dataset.app || "",
    );
    await page.keyboard.press("s");
    await page.waitForSelector("#settings.is-open");
    assertEqual(
      await page.locator("#toggle-fullscreen").getAttribute("aria-checked"),
      "false",
      "fullscreen switch state",
    );
  });

  await test("settings are minimal and keyboard operable", async () => {
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll("#settings .setting-label")].map((node) => node.textContent),
    );
    assertEqual(labels.join("|"), "Start fullscreen|Launch at startup", "settings rows");

    await page.locator("#toggle-fullscreen").click();
    await page.waitForFunction(() =>
      window.__ZEROOS_TEST__.calls.some(
        (c) => c.command === "set_start_fullscreen" && c.args.enabled === true,
      ),
    );
    assertEqual(
      await page.locator("#toggle-fullscreen").getAttribute("aria-checked"),
      "true",
      "fullscreen toggled on",
    );

    await page.locator("#toggle-autostart").click();
    await page.waitForFunction(() =>
      window.__ZEROOS_TEST__.calls.some(
        (c) => c.command === "set_launch_at_startup" && c.args.enabled === true,
      ),
    );
    assertEqual(
      await page.locator("#toggle-autostart").getAttribute("aria-checked"),
      "true",
      "autostart toggled on",
    );
  });

  await test("settings trap focus and Escape restores the tile", async () => {
    await page.locator("#settings-close").focus();
    await page.keyboard.press("Shift+Tab");
    assert(
      await page.evaluate(() => document.querySelector("#settings").contains(document.activeElement)),
      "focus escaped settings",
    );
    await page.keyboard.press("Escape");
    await page.waitForSelector("#settings", { state: "hidden" });
    assertEqual(
      await page.evaluate(() => document.querySelector(".tile.is-focused")?.dataset.app),
      tileBeforeSettings,
      "focus returned to the previously focused tile",
    );
  });

  await test("update notice never steals focus and installs on request", async () => {
    await page.evaluate(() =>
      window.__ZEROOS_TEST__.emit("zeroos:update-available", {
        version: "1.1.0",
        currentVersion: "1.0.0",
        notes: "Faster startup.\nA calmer update flow.",
      }),
    );
    const focusBefore = await page.evaluate(
      () => document.activeElement?.dataset?.app || document.activeElement?.id || "body",
    );
    await page.waitForSelector("#update-banner:not([hidden])");
    assertEqual(
      await page.evaluate(
        () => document.activeElement?.dataset?.app || document.activeElement?.id || "body",
      ),
      focusBefore,
      "focus moved to the update banner",
    );

    await page.click("#update-banner-install");
    await page.waitForSelector("#update-modal.is-open");
    assertEqual(
      await page.locator("#update-modal [data-update-version]").textContent(),
      "1.1.0",
      "version shown",
    );

    await page.click("#update-install");
    await page.evaluate(() =>
      window.__ZEROOS_TEST__.emit("zeroos:update-progress", {
        downloaded: 5 * 1024 * 1024,
        total: 10 * 1024 * 1024,
      }),
    );
    await page.waitForFunction(() =>
      document.querySelector("#update-progress-label")?.textContent.includes("5.0 MB of 10.0 MB"),
    );
    await page.waitForFunction(() =>
      document.querySelector("#update-title")?.textContent === "Update installed",
    );
    assertEqual(
      await page.locator("#update-install").textContent(),
      "Restart now",
      "restart action",
    );
    await page.click("#update-install");
    assertEqual(
      await page.evaluate(() => window.__ZEROOS_TEST__.calls.some((c) => c.command === "restart_app")),
      true,
      "restart command sent",
    );
    await page.keyboard.press("Escape");
    await page.waitForSelector("#update-modal", { state: "hidden" });
  });

  await test("manual update check reports up to date", async () => {
    await page.keyboard.press("s");
    await page.waitForSelector("#settings.is-open");
    await page.click("#check-updates");
    await page.waitForSelector("#toast:not([hidden])");
    assertEqual(await page.locator("#toast").textContent(), "ZeroOS is up to date.", "toast text");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#settings", { state: "hidden" });
  });

  await test("launch errors are friendly, not raw backend errors", async () => {
    await page.evaluate(() => {
      window.__ZEROOS_TEST__.failLaunch = true;
    });
    await page.keyboard.press("Enter");
    await page.waitForFunction(() =>
      document.querySelector("#toast")?.textContent.includes("didn’t open"),
    );
    const toast = await page.locator("#toast").textContent();
    assert(!toast.includes("mock launch failure"), "raw error leaked into UI");
    await page.evaluate(() => {
      window.__ZEROOS_TEST__.failLaunch = false;
    });
    await page.waitForSelector("#launch", { state: "hidden" });
  });

  await test("no console or page errors on the main flow", async () => {
    assertEqual(errors.length, 0, `browser errors: ${errors.join("; ")}`);
  });

  await context.close();

  /* ---------- Responsive layouts ---------- */

  const narrow = await newPage(browser, { width: 900, height: 700 });
  await test("900×700 uses a swipeable single row without page overflow", async () => {
    const metrics = await narrow.page.evaluate(() => {
      const grid = document.querySelector("#tile-grid");
      return {
        width: document.documentElement.scrollWidth,
        viewport: innerWidth,
        scrollable: grid.scrollWidth > grid.clientWidth + 4,
        touchHint: getComputedStyle(document.querySelector(".hint--touch")).display,
        touchHintWidth: document.querySelector(".hint--touch").getBoundingClientRect().width,
      };
    });
    assert(metrics.width <= metrics.viewport + 1, "page overflows horizontally");
    assert(metrics.scrollable, "tile row should scroll horizontally");
    assert(
      metrics.touchHint !== "none" && metrics.touchHintWidth > 0,
      "touch hint is not visible",
    );
  });

  await test("focusing an off-screen tile scrolls it into view", async () => {
    await narrow.page.keyboard.press("End");
    await narrow.page.waitForTimeout(500);
    const visible = await narrow.page.evaluate(() => {
      const grid = document.querySelector("#tile-grid");
      const tile = document.querySelector(".tile.is-focused");
      const gridRect = grid.getBoundingClientRect();
      const tileRect = tile.getBoundingClientRect();
      return {
        scrollLeft: grid.scrollLeft,
        inside: tileRect.left >= gridRect.left - 2 && tileRect.right <= gridRect.right + 2,
      };
    });
    assert(visible.scrollLeft > 0, "row did not scroll");
    assert(visible.inside, "focused tile is still clipped");
  });
  await test("900×700 has no browser errors", async () => {
    assertEqual(narrow.errors.length, 0, narrow.errors.join("; "));
  });
  await narrow.context.close();

  const phone = await newPage(browser, { width: 390, height: 844 });
  await test("390×844 remains usable with large tiles", async () => {
    const metrics = await phone.page.evaluate(() => {
      const tile = document.querySelector(".tile");
      const rect = tile.getBoundingClientRect();
      return {
        pageWidth: document.documentElement.scrollWidth,
        viewport: innerWidth,
        tileWidth: rect.width,
        tileHeight: rect.height,
        clock: getComputedStyle(document.querySelector("#clock")).display,
        columns: getComputedStyle(document.querySelector("#tile-grid")).display,
      };
    });
    assert(metrics.pageWidth <= metrics.viewport + 1, "phone page overflows");
    assert(metrics.tileWidth >= 150 && metrics.tileHeight >= 230, "phone tile is too small");
    assertEqual(metrics.clock, "none", "clock hidden on phone");
    assertEqual(metrics.columns, "flex", "phone uses the swipe row");
  });
  await test("390×844 has no browser errors", async () => {
    assertEqual(phone.errors.length, 0, phone.errors.join("; "));
  });
  await phone.context.close();

  /* ---------- Reduced motion and accessibility ---------- */

  const calm = await newPage(browser, { width: 1280, height: 800 }, { reducedMotion: "reduce" });
  await test("reduced-motion preference removes animation time", async () => {
    const duration = await calm.page.evaluate(() =>
      getComputedStyle(document.querySelector(".tile")).animationDuration,
    );
    assert(parseFloat(duration) < 0.01, `animation still runs (${duration})`);
  });
  await test("all interactive controls have accessible names", async () => {
    const unnamed = await calm.page.evaluate(() =>
      [...document.querySelectorAll("button")]
        .filter((button) => {
          const labelledBy = button.getAttribute("aria-labelledby");
          const labelNode = labelledBy ? document.getElementById(labelledBy) : null;
          const name =
            button.getAttribute("aria-label") ||
            labelNode?.textContent.trim() ||
            button.textContent.trim() ||
            button.getAttribute("title");
          return !name;
        })
        .map((button) => button.outerHTML.slice(0, 90)),
    );
    assertEqual(unnamed.length, 0, `unnamed buttons: ${unnamed.join(" | ")}`);
  });
  await test("reduced-motion run has no browser errors", async () => {
    assertEqual(calm.errors.length, 0, calm.errors.join("; "));
  });
  await calm.context.close();

  await browser.close();
  await new Promise((resolve) => server.close(resolve));

  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} checks passed${
      failed.length ? ` — ${failed.length} failed` : ""
    }`,
  );
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
