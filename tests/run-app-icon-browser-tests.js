"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const appIconModel = require("../js/app-icon-model.js");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(ROOT, "work", "app-icon-customization");
const CUSTOM_NAMES = {
  chat: "星语对话",
  sms: "传讯",
  "world-books": "星书",
  settings: "控制台",
  memory: "回忆",
  "self-profile": "我的角色",
};
const CUSTOM_COLORS = {
  chat: "#d98686",
  sms: "#79b4d8",
  "world-books": "#e2bd67",
  settings: "#87bda9",
  memory: "#a89bd2",
  "self-profile": "#d59bb7",
};

const sleep = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function contentTypeFor(filePath) {
  return (
    {
      ".css": "text/css; charset=utf-8",
      ".html": "text/html; charset=utf-8",
      ".ico": "image/x-icon",
      ".jpeg": "image/jpeg",
      ".jpg": "image/jpeg",
      ".js": "application/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".png": "image/png",
      ".svg": "image/svg+xml; charset=utf-8",
      ".webmanifest": "application/manifest+json; charset=utf-8",
      ".woff": "font/woff",
      ".woff2": "font/woff2",
    }[path.extname(filePath).toLowerCase()] || "application/octet-stream"
  );
}

function createStaticServer() {
  return http.createServer((request, response) => {
    try {
      const requestUrl = new URL(request.url || "/", "http://127.0.0.1");
      if (requestUrl.pathname === "/favicon.ico") {
        response.writeHead(204);
        response.end();
        return;
      }

      const relativePath =
        requestUrl.pathname === "/"
          ? "index.html"
          : decodeURIComponent(requestUrl.pathname).replace(/^\/+/, "");
      const filePath = path.resolve(ROOT, relativePath);
      if (
        filePath !== ROOT &&
        !filePath.startsWith(`${ROOT}${path.sep}`)
      ) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
      }
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        response.writeHead(404, {
          "Content-Type": "text/plain; charset=utf-8",
        });
        response.end("Not found");
        return;
      }

      const body = fs.readFileSync(filePath);
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": contentTypeFor(filePath),
        "Content-Length": String(body.length),
      });
      response.end(body);
    } catch (error) {
      response.writeHead(500, {
        "Content-Type": "text/plain; charset=utf-8",
      });
      response.end(error?.message || "Static server error");
    }
  });
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve(server.address().port);
    });
  });
}

async function waitForFile(filePath, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(filePath)) return;
    await sleep(60);
  }
  throw new Error(`Timed out waiting for ${filePath}`);
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${url}`);
  }
  return response.json();
}

function createCdpClient(webSocketUrl) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(webSocketUrl);
    const pending = new Map();
    const errors = [];
    let nextId = 0;

    const failPending = (error) => {
      for (const entry of pending.values()) {
        entry.reject(error);
      }
      pending.clear();
    };

    socket.addEventListener("message", (event) => {
      let message;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (message.id) {
        const entry = pending.get(message.id);
        if (!entry) return;
        pending.delete(message.id);
        if (message.error) {
          entry.reject(
            new Error(
              `CDP ${entry.method} failed: ${
                message.error.message || "unknown error"
              }`,
            ),
          );
        } else {
          entry.resolve(message.result || {});
        }
        return;
      }

      if (message.method === "Runtime.exceptionThrown") {
        const description =
          message.params?.exceptionDetails?.exception?.description ||
          message.params?.exceptionDetails?.text ||
          "Browser runtime exception";
        errors.push(`Runtime exception: ${description}`);
      }
      if (
        message.method === "Log.entryAdded" &&
        message.params?.entry?.level === "error"
      ) {
        const entry = message.params.entry;
        errors.push(
          `${entry.text || "Browser console error"}${
            entry.url ? ` (${entry.url})` : ""
          }`,
        );
      }
    });

    socket.addEventListener("close", () => {
      failPending(new Error("Chrome DevTools WebSocket closed."));
    });

    socket.addEventListener("error", () => {
      failPending(new Error("Chrome DevTools WebSocket failed."));
    });

    socket.addEventListener("open", () => {
      const send = (method, params = {}) =>
        new Promise((resolveCommand, rejectCommand) => {
          const id = ++nextId;
          pending.set(id, {
            method,
            resolve: resolveCommand,
            reject: rejectCommand,
          });
          socket.send(JSON.stringify({ id, method, params }));
        });

      const evaluate = async (expression) => {
        const result = await send("Runtime.evaluate", {
          expression,
          returnByValue: true,
          awaitPromise: true,
          userGesture: true,
        });
        if (result.exceptionDetails) {
          throw new Error(
            result.exceptionDetails.exception?.description ||
              result.exceptionDetails.text ||
              "JavaScript evaluation failed",
          );
        }
        return result.result?.value;
      };

      resolve({
        close: () => socket.close(),
        errors,
        evaluate,
        send,
      });
    });

    setTimeout(
      () => reject(new Error("Timed out connecting to Chrome DevTools.")),
      15000,
    );
  });
}

async function waitForValue(cdp, expression, label, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const value = await cdp.evaluate(expression);
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(100);
  }
  throw new Error(
    `Timed out waiting for ${label}${
      lastError ? `: ${lastError.message}` : ""
    }`,
  );
}

async function setViewport(cdp, width, height, mobile) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile,
  });
  await sleep(220);
}

async function waitForAppReady(cdp) {
  await waitForValue(
    cdp,
    `window.PocketLabAppIconModel &&
      window.PocketLabAppIconStore &&
      window.PocketLabAppIconSettings &&
      document.documentElement.dataset.pocketLabReady === "true" &&
      document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
    "app initialization",
    30000,
  );
}

async function unlockApp(cdp) {
  await cdp.evaluate(
    `document.getElementById("lock-unlock-hint").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("lock-screen").classList.contains("is-unlocked") &&
      document.getElementById("lock-screen").getAttribute("aria-hidden") === "true"`,
    "lock screen unlock",
  );
}

async function openIconLayout(cdp) {
  await cdp.evaluate(
    `document.getElementById("open-settings-app").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("settings-view").classList.contains("is-active") &&
      document.getElementById("settings-title").textContent === "设置"`,
    "settings menu",
  );
  await cdp.evaluate(
    `document.getElementById("settings-beautify-section").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("beautify-view").classList.contains("is-active") &&
      document.getElementById("beautify-title").textContent === "美化"`,
    "beautify menu",
  );
  await cdp.evaluate(
    `document.querySelector('[data-beautify-main="layout"]').click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("beautify-view").dataset.beautifyCurrentPage === "layout" &&
      document.getElementById("beautify-title").textContent === "图标布局"`,
    "icon layout page",
  );
  await waitForValue(
    cdp,
    `(() => {
      const transform = getComputedStyle(
        document.getElementById("beautify-view")
      ).transform;
      return transform === "none" ||
        transform === "matrix(1, 0, 0, 1, 0, 0)";
    })()`,
    "icon layout animation",
  );
}

async function returnHome(cdp) {
  await cdp.evaluate(
    `document.getElementById("beautify-back").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("beautify-view").dataset.beautifyCurrentPage === "menu"`,
    "beautify menu after layout",
  );
  await cdp.evaluate(
    `document.getElementById("beautify-back").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("settings-view").classList.contains("is-active")`,
    "settings after beautify",
  );
  await cdp.evaluate(
    `document.getElementById("settings-back").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("home-view").classList.contains("is-active") &&
      getComputedStyle(document.getElementById("settings-view")).visibility === "hidden" &&
      getComputedStyle(document.getElementById("beautify-view")).visibility === "hidden" &&
      (() => {
        const transform = getComputedStyle(
          document.getElementById("home-view")
        ).transform;
        return transform === "none" ||
          transform === "matrix(1, 0, 0, 1, 0, 0)";
      })()`,
    "home",
  );
  const warningVisible = await cdp.evaluate(
    `!document.getElementById("service-warning").classList.contains("is-hidden")`,
  );
  if (warningVisible) {
    await cdp.evaluate(
      `document.getElementById("service-warning-dismiss").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("service-warning").classList.contains("is-hidden")`,
      "dismiss service warning",
    );
  }
}

async function renameApp(cdp, appId, name) {
  await cdp.evaluate(`
    (() => {
      const card = document.querySelector(
        '[data-app-icon-app="${appId}"]'
      );
      const input = card.querySelector("[data-app-icon-name]");
      input.value = ${JSON.stringify(name)};
      input.dispatchEvent(new Event("input", { bubbles: true }));
      card.querySelector('[data-app-icon-action="save-name"]').click();
    })()
  `);
  await waitForValue(
    cdp,
    `(() => {
      const card = document.querySelector(
        '[data-app-icon-app="${appId}"]'
      );
      const tile = document.querySelector(
        '[data-home-app-id="${appId}"]'
      );
      return !card.classList.contains("is-busy") &&
        card.querySelector("[data-app-icon-name]").value === ${JSON.stringify(name)} &&
        tile.querySelector(".home-app-label").textContent.trim() === ${JSON.stringify(name)} &&
        tile.dataset.homeAppName === ${JSON.stringify(name)} &&
        tile.getAttribute("aria-label") === ${JSON.stringify(`打开${name}`)};
    })()`,
    `renamed APP ${appId}`,
  );
}

async function uploadAppIcon(cdp, appId, color) {
  await cdp.evaluate(`
    (async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 48;
      const context = canvas.getContext("2d");
      context.fillStyle = ${JSON.stringify(color)};
      context.fillRect(0, 0, 48, 48);
      context.fillStyle = "rgba(255,255,255,0.8)";
      context.beginPath();
      context.arc(24, 24, 12, 0, Math.PI * 2);
      context.fill();
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      const file = new File([blob], ${JSON.stringify(`${appId}.png`)}, {
        type: "image/png"
      });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const card = document.querySelector(
        '[data-app-icon-app="${appId}"]'
      );
      const input = card.querySelector("[data-app-icon-file]");
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    })()
  `);
  await waitForValue(
    cdp,
    `(() => {
      const card = document.querySelector(
        '[data-app-icon-app="${appId}"]'
      );
      const previewImage = card.querySelector("[data-app-icon-preview-image]");
      const tile = document.querySelector(
        '[data-home-app-id="${appId}"]'
      );
      const tileImage = tile.querySelector(".app-custom-icon-image");
      return !card.classList.contains("is-busy") &&
        card.querySelector("[data-app-icon-type]").textContent === "自定义图标" &&
        !previewImage.hidden &&
        previewImage.complete &&
        previewImage.naturalWidth > 0 &&
        tile.querySelector(".app-icon").classList.contains("has-custom-icon") &&
        !tileImage.hidden &&
        tileImage.complete &&
        tileImage.naturalWidth > 0 &&
        tileImage.src.startsWith("blob:");
    })()`,
    `uploaded APP icon ${appId}`,
  );
}

async function readAllUiState(cdp) {
  return cdp.evaluate(`
    (() => {
      const cards = [...document.querySelectorAll("[data-app-icon-app]")];
      return {
        cardCount: cards.length,
        cardIds: cards.map((card) => card.dataset.appIconApp),
        cardRects: cards.map((card) => {
          const rect = card.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            width: rect.width
          };
        }),
        cardAncestors: cards.slice(0, 1).flatMap((card) => {
          const ancestors = [];
          let node = card.parentElement;
          while (node && ancestors.length < 8) {
            const rect = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            ancestors.push({
              className: node.className,
              left: rect.left,
              right: rect.right,
              width: rect.width,
              paddingLeft: style.paddingLeft,
              paddingRight: style.paddingRight,
              boxSizing: style.boxSizing
            });
            node = node.parentElement;
          }
          return ancestors;
        }),
        labels: [...document.querySelectorAll("[data-home-app-id]")].map((tile) => ({
          id: tile.dataset.homeAppId,
          label: tile.querySelector(".home-app-label")?.textContent.trim() || "",
          hasCustomIcon: tile.querySelector(".app-icon")?.classList.contains("has-custom-icon") || false,
          imageSrc: tile.querySelector(".app-custom-icon-image")?.getAttribute("src") || ""
        })),
        cardBeyondViewport: cards.some((card) => {
          const rect = card.getBoundingClientRect();
          return rect.left < -1 || rect.right > window.innerWidth + 1;
        }),
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth
      };
    })()
  `);
}

async function captureScreenshot(cdp, fileName) {
  const screenshot = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  const target = path.join(ARTIFACT_DIR, fileName);
  fs.writeFileSync(target, Buffer.from(screenshot.data, "base64"));
  return target;
}

async function reloadPage(cdp) {
  await cdp.evaluate(`window.__appIconReloadMarker = true`);
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitForValue(
    cdp,
    `!window.__appIconReloadMarker &&
      document.documentElement.dataset.pocketLabReady === "true" &&
      document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
    "page reload",
    30000,
  );
  await unlockApp(cdp);
}

async function readTileRect(cdp, appId) {
  return cdp.evaluate(`
    (() => {
      const rect = document
        .querySelector('[data-home-app-id="${appId}"]')
        .getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2
      };
    })()
  `);
}

async function inspectDragGhost(cdp, appId) {
  const rect = await readTileRect(cdp, appId);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: rect.centerX,
    y: rect.centerY,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: rect.centerX,
    y: rect.centerY,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await sleep(650);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: rect.centerX + 22,
    y: rect.centerY + 18,
    button: "left",
    buttons: 1,
  });
  await waitForValue(
    cdp,
    `document.querySelector(".home-app-drag-ghost") !== null`,
    "home drag ghost",
  );
  const state = await cdp.evaluate(`
    (() => {
      const ghost = document.querySelector(".home-app-drag-ghost");
      const image = ghost.querySelector(".app-custom-icon-image");
      return {
        appId: ghost.dataset.homeAppId,
        label: ghost.querySelector(".home-app-label").textContent.trim(),
        imageVisible: !image.hidden && image.complete && image.naturalWidth > 0,
        imageSource: image.getAttribute("src") || "",
        editing: document.getElementById("home-view").classList.contains("is-editing")
      };
    })()
  `);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: rect.centerX + 22,
    y: rect.centerY + 18,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await sleep(180);
  return state;
}

async function run() {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const server = createStaticServer();
  const serverPort = await listen(server);
  const userDataDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "app-icon-browser-"),
  );
  let chrome = null;
  let cdp = null;

  try {
    chrome = spawn(
      CHROME_PATH,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--remote-debugging-port=0",
        `--user-data-dir=${userDataDirectory}`,
        "about:blank",
      ],
      {
        stdio: "ignore",
        windowsHide: true,
      },
    );

    const devtoolsFile = path.join(userDataDirectory, "DevToolsActivePort");
    await waitForFile(devtoolsFile, 15000);
    const [devtoolsPort] = fs
      .readFileSync(devtoolsFile, "utf8")
      .trim()
      .split(/\r?\n/);
    if (!devtoolsPort) {
      throw new Error("Chrome did not publish a DevTools port.");
    }

    let page = null;
    const pageDeadline = Date.now() + 15000;
    while (!page && Date.now() < pageDeadline) {
      try {
        const pages = await fetchJson(
          `http://127.0.0.1:${devtoolsPort}/json/list`,
        );
        page = pages.find(
          (entry) => entry.type === "page" && entry.webSocketDebuggerUrl,
        );
      } catch {
        await sleep(100);
      }
    }
    if (!page) throw new Error("Chrome page did not start.");

    cdp = await createCdpClient(page.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `localStorage.setItem("pocket-lab-lock-password-enabled", "false");`,
    });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await setViewport(cdp, 390, 844, true);

    const url = `http://127.0.0.1:${serverPort}/`;
    await cdp.send("Page.navigate", { url });
    await waitForAppReady(cdp);
    await unlockApp(cdp);

    await openIconLayout(cdp);
    let state = await readAllUiState(cdp);
    assert.equal(state.cardCount, appIconModel.APPS.length);
    assert.deepEqual(
      state.cardIds,
      appIconModel.APPS.map((app) => app.id),
    );
    assert.equal(
      state.cardBeyondViewport,
      false,
      JSON.stringify({ rects: state.cardRects, ancestors: state.cardAncestors }),
    );
    assert.equal(state.horizontalOverflow, false);

    for (const app of appIconModel.APPS) {
      await renameApp(cdp, app.id, CUSTOM_NAMES[app.id]);
    }
    for (const app of appIconModel.APPS) {
      await uploadAppIcon(cdp, app.id, CUSTOM_COLORS[app.id]);
    }

    state = await readAllUiState(cdp);
    for (const app of appIconModel.APPS) {
      const tile = state.labels.find((item) => item.id === app.id);
      assert.equal(tile.label, CUSTOM_NAMES[app.id]);
      assert.equal(tile.hasCustomIcon, true);
      assert.match(tile.imageSrc, /^blob:/);
    }

    const badgeLayering = await cdp.evaluate(`
      (() => {
        const badge = document.getElementById("sms-unread-badge");
        const image = document
          .querySelector('[data-home-app-id="sms"] .app-custom-icon-image');
        badge.hidden = false;
        badge.textContent = "1";
        return {
          imageZIndex: Number.parseInt(getComputedStyle(image).zIndex, 10),
          badgeZIndex: Number.parseInt(getComputedStyle(badge).zIndex, 10)
        };
      })()
    `);
    assert.ok(badgeLayering.badgeZIndex > badgeLayering.imageZIndex);

    const layoutScreenshot = await captureScreenshot(
      cdp,
      "app-icon-layout-mobile.png",
    );
    await returnHome(cdp);
    const homeScreenshot = await captureScreenshot(
      cdp,
      "app-icon-home-mobile.png",
    );

    const ghost = await inspectDragGhost(cdp, "chat");
    assert.equal(ghost.editing, true);
    assert.equal(ghost.appId, "chat");
    assert.equal(ghost.label, CUSTOM_NAMES.chat);
    assert.equal(ghost.imageVisible, true);
    assert.match(ghost.imageSource, /^blob:/);
    await cdp.evaluate(
      `document.getElementById("home-edit-done").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("home-edit-done").hidden &&
        !document.getElementById("home-view").classList.contains("is-editing")`,
      "exit home edit mode",
    );

    await reloadPage(cdp);
    await waitForValue(
      cdp,
      `[...document.querySelectorAll("[data-home-app-id]")].every((tile) => {
        const expected = ${JSON.stringify(CUSTOM_NAMES)}[tile.dataset.homeAppId];
        const image = tile.querySelector(".app-custom-icon-image");
        return tile.querySelector(".home-app-label").textContent.trim() === expected &&
          image &&
          !image.hidden &&
          image.complete &&
          image.naturalWidth > 0;
      })`,
      "persisted custom APP names and icons",
    );

    const backupResult = await cdp.evaluate(`
      (async () => {
        const text = await window.PocketLabBackup.createJson();
        const backup = JSON.parse(text);
        await window.PocketLabBackup.importBackup(backup);
        await window.PocketLabAppIconSettings.reload();
        const record = backup.appData.find(
          (entry) => entry.appId === ${JSON.stringify(appIconModel.STORAGE_KEY)}
        );
        return {
          record,
          imageIds: backup.images.map((image) => image.id),
          importedMetadata: window.PocketLabAppIconModel.normalizeMetadata(
            record?.data
          )
        };
      })()
    `);
    assert.ok(backupResult.record, "backup must contain APP icon metadata");
    for (const app of appIconModel.APPS) {
      assert.equal(
        backupResult.record.data.apps[app.id].name,
        CUSTOM_NAMES[app.id],
      );
      assert.equal(
        backupResult.record.data.apps[app.id].imageId,
        app.imageId,
      );
      assert.ok(
        backupResult.imageIds.includes(app.imageId),
        `backup must contain ${app.imageId}`,
      );
    }
    await waitForValue(
      cdp,
      `[...document.querySelectorAll("[data-home-app-id]")].every((tile) => {
        const expected = ${JSON.stringify(CUSTOM_NAMES)}[tile.dataset.homeAppId];
        const image = tile.querySelector(".app-custom-icon-image");
        return tile.querySelector(".home-app-label").textContent.trim() === expected &&
          image &&
          !image.hidden &&
          image.complete &&
          image.naturalWidth > 0;
      })`,
      "APP icons after backup import",
    );

    await openIconLayout(cdp);
    await cdp.evaluate(`
      document
        .querySelector('[data-app-icon-app="memory"] [data-app-icon-action="reset-name"]')
        .click()
    `);
    await waitForValue(
      cdp,
      `document
        .querySelector('[data-home-app-id="memory"] .home-app-label')
        .textContent.trim() === "记忆" &&
        document
          .querySelector('[data-app-icon-app="memory"] [data-app-icon-name]')
          .value === "记忆"`,
      "memory APP default name",
    );
    assert.equal(
      await cdp.evaluate(
        `document
          .querySelector('[data-home-app-id="memory"] .app-icon')
          .classList.contains("has-custom-icon")`,
      ),
      true,
      "resetting the name must keep the custom icon",
    );
    await cdp.evaluate(`
      document
        .querySelector('[data-app-icon-app="memory"] [data-app-icon-action="reset-icon"]')
        .click()
    `);
    await waitForValue(
      cdp,
      `!document
        .querySelector('[data-home-app-id="memory"] .app-icon')
        .classList.contains("has-custom-icon") &&
        document
          .querySelector('[data-app-icon-app="memory"] [data-app-icon-preview-image]')
          .hidden &&
        document
          .querySelector('[data-home-app-id="chat"] .app-icon')
          .classList.contains("has-custom-icon")`,
      "memory APP default icon",
    );

    await reloadPage(cdp);
    await waitForValue(
      cdp,
      `document
        .querySelector('[data-home-app-id="memory"] .home-app-label')
        .textContent.trim() === "记忆" &&
        !document
          .querySelector('[data-home-app-id="memory"] .app-icon')
          .classList.contains("has-custom-icon") &&
        document
          .querySelector('[data-home-app-id="chat"] .home-app-label')
          .textContent.trim() === ${JSON.stringify(CUSTOM_NAMES.chat)}`,
      "persisted APP reset",
    );

    await openIconLayout(cdp);
    for (const viewport of [
      { width: 320, height: 568, mobile: true, label: "narrow mobile" },
      { width: 390, height: 844, mobile: true, label: "mobile" },
      { width: 1280, height: 900, mobile: false, label: "desktop" },
    ]) {
      await setViewport(
        cdp,
        viewport.width,
        viewport.height,
        viewport.mobile,
      );
      state = await readAllUiState(cdp);
      assert.equal(
        state.horizontalOverflow,
        false,
        `${viewport.label} horizontal overflow`,
      );
      assert.equal(
        state.cardBeyondViewport,
        false,
        `${viewport.label} card overflow`,
      );
      assert.equal(state.cardCount, appIconModel.APPS.length);
    }

    const runtimeErrors = cdp.errors.filter(
      (message) =>
        !message.includes("Failed to load resource") &&
        !message.includes("favicon"),
    );
    assert.deepEqual(runtimeErrors, []);

    console.log(
      JSON.stringify(
        {
          ok: true,
          layoutScreenshot,
          homeScreenshot,
          checked: [
            "all six APP cards render without horizontal overflow",
            "all six APP names update home tiles and accessibility labels",
            "all six APP images upload, crop, preview, and update home tiles",
            "Dock APP uses the same custom name and image data",
            "SMS unread badge stays above custom icon images",
            "home drag ghost retains custom name and image",
            "names and images persist after reload",
            "APP icon metadata and six image blobs enter JSON backups",
            "backup import restores APP names and images",
            "default name and icon reset independently and persist",
            "narrow mobile, mobile, and desktop layout bounds",
            "no unexpected browser runtime errors",
          ],
        },
        null,
        2,
      ),
    );
  } finally {
    cdp?.close();
    if (chrome && !chrome.killed) chrome.kill();
    await new Promise((resolve) => server.close(resolve));
    await sleep(500);
    try {
      fs.rmSync(userDataDirectory, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      });
    } catch (error) {
      console.warn(`Could not remove temporary Chrome profile: ${error.message}`);
    }
  }
}

run().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
