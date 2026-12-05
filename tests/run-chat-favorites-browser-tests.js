"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(ROOT, "work", "chat-favorites-browser");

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
    const runtimeExceptions = [];
    let nextId = 0;
    let settled = false;

    const failPending = (error) => {
      for (const entry of pending.values()) entry.reject(error);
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
        runtimeExceptions.push(`Runtime exception: ${description}`);
      }
    });

    socket.addEventListener("close", () => {
      failPending(new Error("Chrome DevTools WebSocket closed."));
    });
    socket.addEventListener("error", () => {
      failPending(new Error("Chrome DevTools WebSocket failed."));
    });
    socket.addEventListener("open", () => {
      if (settled) return;
      settled = true;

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
        evaluate,
        runtimeExceptions,
        send,
      });
    });

    setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("Timed out connecting to Chrome DevTools."));
    }, 15000);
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

function buildInjectedScript() {
  return `
(() => {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  localStorage.setItem("pocket-lab-api-url", "https://placeholder.example/v1");
  localStorage.setItem("pocket-lab-api-key", "placeholder-api-key");
  localStorage.setItem("pocket-lab-model-name", "placeholder-model");
  localStorage.setItem("pocket-lab-connected", "true");
  localStorage.setItem("pocket-lab-lock-password-enabled", "false");

  const jsonResponse = (payload, status) =>
    new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });

  globalThis.fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string" ? input : input.url,
      location.href
    );
    if (url.pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        service: "chat-favorites-browser-test"
      });
    }
    return nativeFetch(input, init);
  };
})();
`;
}

async function setViewport(cdp, width, height, mobile = true) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
  await sleep(180);
}

async function waitForAppReady(cdp) {
  await waitForValue(
    cdp,
    `window.PocketLabStorage &&
      window.PocketLabChatMessageActions &&
      window.PocketLabFavoritesApp &&
      document.documentElement.dataset.pocketLabReady === "true" &&
      document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
    "app initialization",
    30000,
  );
}

async function unlockApp(cdp) {
  await cdp.evaluate(`document.getElementById("lock-unlock-hint").click()`);
  await waitForValue(
    cdp,
    `document.getElementById("lock-screen").classList.contains("is-unlocked") &&
      document.getElementById("lock-screen").getAttribute("aria-hidden") === "true"`,
    "lock screen unlock",
  );
}

async function reloadApp(cdp) {
  await cdp.evaluate(`window.__favoritesReloadMarker = true`);
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitForValue(
    cdp,
    `!window.__favoritesReloadMarker &&
      document.documentElement.dataset.pocketLabReady === "true" &&
      document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
    "page reload",
    30000,
  );
  await unlockApp(cdp);
}

async function waitForView(cdp, viewId, label) {
  await waitForValue(
    cdp,
    `(() => {
      const view = document.getElementById(${JSON.stringify(viewId)});
      if (!view?.classList.contains("is-active")) return false;
      if (view.classList.contains("is-app-opening")) return false;
      const transform = getComputedStyle(view).transform;
      return transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)";
    })()`,
    label,
  );
}

async function openCharacterChat(cdp, characterId) {
  await cdp.evaluate(`document.getElementById("open-chat-app").click()`);
  await waitForView(cdp, "character-list-view", "character list");
  await waitForValue(
    cdp,
    `Boolean(document.querySelector('#character-list [data-character-id="${characterId}"]'))`,
    "character row",
  );
  await cdp.evaluate(
    `document.querySelector('#character-list [data-character-id="${characterId}"]').click()`,
  );
  await waitForView(cdp, "chat-view", "character chat");
}

async function goHome(cdp) {
  await cdp.evaluate(`document.getElementById("chat-back").click()`);
  await waitForView(cdp, "character-list-view", "character list on return");
  await cdp.evaluate(`document.getElementById("character-list-back").click()`);
  await waitForView(cdp, "home-view", "home on return");
}

async function openFavorites(cdp) {
  await cdp.evaluate(`document.getElementById("open-favorites-app").click()`);
  await waitForView(cdp, "favorites-view", "favorites view");
  await waitForValue(
    cdp,
    `!document.getElementById("favorites-list").textContent.includes("正在读取收藏")`,
    "favorites load",
  );
}

async function switchChatMode(cdp, expectedMode) {
  const currentMode = await cdp.evaluate(
    `document.querySelector("#chat-mode-switch [data-chat-mode]")?.dataset.chatMode || ""`,
  );
  if (currentMode !== expectedMode) {
    await cdp.evaluate(
      `document.querySelector("#chat-mode-switch [data-chat-mode]").click()`,
    );
  }
  await waitForValue(
    cdp,
    `document.querySelector("#chat-mode-switch [data-chat-mode]").dataset.chatMode ===
        ${JSON.stringify(expectedMode)} &&
      document.getElementById(${JSON.stringify(
        `chat-${expectedMode}-page`,
      )}).classList.contains("is-active")`,
    `${expectedMode} chat mode`,
  );
}

async function longPressMessage(
  cdp,
  messageId,
  pointerId,
  partIndex = null,
) {
  const point = await cdp.evaluate(`
    (async () => {
      const row = [...document.querySelectorAll(
        ".chat-mode-page.is-active .message-row[data-message-id]"
      )].find((item) => item.dataset.messageId === ${JSON.stringify(messageId)});
      if (!row) throw new Error("Message row not found: ${messageId}");
      row.scrollIntoView({ block: "center", behavior: "instant" });
      await new Promise((resolve) => setTimeout(resolve, 70));
      const targets = [...row.querySelectorAll("[data-chat-message-target]")];
      const target = ${JSON.stringify(partIndex)} === null
        ? targets[0]
        : targets.find(
            (item) =>
              Number(item.dataset.messagePartIndex) === ${JSON.stringify(partIndex)}
          );
      if (!target) {
        throw new Error(
          "Message target not found: ${messageId} / ${partIndex} | " +
          JSON.stringify(targets.map((item) => item.dataset.messagePartIndex ?? null))
        );
      }
      const rect = target.getBoundingClientRect();
      const clientX = rect.left + Math.min(rect.width / 2, 44);
      const clientY = rect.top + Math.min(rect.height / 2, 24);
      target.dispatchEvent(new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        pointerId: ${pointerId},
        pointerType: "touch",
        isPrimary: true,
        buttons: 1,
        clientX,
        clientY
      }));
      return { clientX, clientY };
    })()
  `);
  await sleep(640);
  await cdp.evaluate(`
    (() => {
      const row = [...document.querySelectorAll(
        ".chat-mode-page.is-active .message-row[data-message-id]"
      )].find((item) => item.dataset.messageId === ${JSON.stringify(messageId)});
      const targets = [...(row?.querySelectorAll("[data-chat-message-target]") || [])];
      const target = ${JSON.stringify(partIndex)} === null
        ? targets[0]
        : targets.find(
            (item) =>
              Number(item.dataset.messagePartIndex) === ${JSON.stringify(partIndex)}
          );
      target?.dispatchEvent(new PointerEvent("pointerup", {
        bubbles: true,
        cancelable: true,
        pointerId: ${pointerId},
        pointerType: "touch",
        isPrimary: true,
        buttons: 0,
        clientX: ${point.clientX},
        clientY: ${point.clientY}
      }));
    })()
  `);
  await waitForValue(
    cdp,
    `!document.querySelector(".chat-message-actions-layer").hidden`,
    `message actions for ${messageId}`,
  );
}

async function clickMessageAction(cdp, action) {
  const selector = `.chat-message-actions-layer [data-chat-message-action='${action}']`;
  await cdp.evaluate(`
    (() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      if (!button) throw new Error("Message action not found: ${action}");
      if (button.disabled) throw new Error("Message action disabled: ${action}");
      button.click();
    })()
  `);
  await waitForValue(
    cdp,
    `document.querySelector(".chat-message-actions-layer").hidden`,
    `${action} action completion`,
  );
}

async function loadFavorites(cdp) {
  return cdp.evaluate(`
    window.PocketLabChatFavoritesStore.load().then((data) => data.records)
  `);
}

async function captureScreenshot(cdp, fileName) {
  const result = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const filePath = path.join(ARTIFACT_DIR, fileName);
  fs.writeFileSync(filePath, Buffer.from(result.data, "base64"));
  return filePath;
}

async function run() {
  const staticServer = createStaticServer();
  const serverPort = await listen(staticServer);
  const profileDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "pocketlab-chat-favorites-"),
  );
  let chromeProcess = null;
  let cdp = null;

  try {
    if (!fs.existsSync(CHROME_PATH)) {
      throw new Error(`Chrome not found: ${CHROME_PATH}`);
    }

    chromeProcess = spawn(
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
        `--user-data-dir=${profileDirectory}`,
        "about:blank",
      ],
      { stdio: "ignore", windowsHide: true },
    );

    const devtoolsFile = path.join(profileDirectory, "DevToolsActivePort");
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
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: buildInjectedScript(),
    });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await setViewport(cdp, 390, 844);

    await cdp.send("Page.navigate", {
      url: `http://127.0.0.1:${serverPort}/`,
    });
    await waitForAppReady(cdp);
    await unlockApp(cdp);

    await cdp.evaluate(`
      (async () => {
        await window.PocketLabStorage.open();
        const primaryId = "favorite-primary-role";
        const secondaryId = "favorite-secondary-role";
        await window.PocketLabStorage.saveCharacter({
          id: primaryId,
          name: "收藏测试角色",
          persona: "用于收藏回归测试。"
        });
        await window.PocketLabStorage.saveCharacter({
          id: secondaryId,
          name: "第二收藏角色",
          persona: "用于验证角色隔离。"
        });
        await window.PocketLabStorage.saveMessagesForCharacter(primaryId, [
          {
            id: "favorite-user-online",
            role: "user",
            content: "USER WHOLE MESSAGE TOKEN",
            chatMode: "online",
            createdAt: 1764700001000
          },
          {
            id: "favorite-assistant-online",
            role: "assistant",
            content: "FIRST BUBBLE TOKEN\\nSECOND BUBBLE TOKEN\\nTHIRD BUBBLE TOKEN",
            speech: "FIRST BUBBLE TOKEN\\nSECOND BUBBLE TOKEN\\nTHIRD BUBBLE TOKEN",
            emotion: "平静",
            thought: "只收藏选中的气泡。",
            replyLines: [
              "FIRST BUBBLE TOKEN",
              "SECOND BUBBLE TOKEN",
              "THIRD BUBBLE TOKEN"
            ],
            maxConsecutiveMessages: 3,
            chatMode: "online",
            createdAt: 1764700002000
          },
          {
            id: "favorite-assistant-offline",
            role: "assistant",
            content: "OFFLINE FIRST LINE\\nOFFLINE SECOND LINE",
            speech: "OFFLINE FIRST LINE\\nOFFLINE SECOND LINE",
            chatMode: "offline",
            createdAt: 1764700003000
          }
        ]);
        await window.PocketLabStorage.saveMessagesForCharacter(secondaryId, [
          {
            id: "favorite-secondary-message",
            role: "assistant",
            content: "SECONDARY CHARACTER TOKEN",
            chatMode: "online",
            createdAt: 1764700004000
          }
        ]);
      })()
    `);

    await reloadApp(cdp);
    await openCharacterChat(cdp, "favorite-primary-role");
    await switchChatMode(cdp, "online");

    await longPressMessage(cdp, "favorite-user-online", 101);
    await clickMessageAction(cdp, "favorite");
    let records = await loadFavorites(cdp);
    const userFavorite = records.find(
      (record) => record.messageId === "favorite-user-online",
    );
    assert.ok(userFavorite, "user message should be favorited");
    assert.equal(userFavorite.sender, "user");
    assert.equal(userFavorite.bubbleIndex, null);
    assert.equal(userFavorite.content, "USER WHOLE MESSAGE TOKEN");

    await longPressMessage(cdp, "favorite-assistant-online", 102, 1);
    await clickMessageAction(cdp, "favorite");
    records = await loadFavorites(cdp);
    const bubbleFavorite = records.find(
      (record) =>
        record.messageId === "favorite-assistant-online" &&
        record.bubbleIndex === 1,
    );
    assert.ok(bubbleFavorite, "selected assistant bubble should be favorited");
    assert.equal(bubbleFavorite.sender, "assistant");
    assert.equal(bubbleFavorite.content, "SECOND BUBBLE TOKEN");

    await longPressMessage(cdp, "favorite-user-online", 103);
    await clickMessageAction(cdp, "favorite");
    records = await loadFavorites(cdp);
    assert.equal(records.length, 2, "duplicate favorite must not be stored");
    await waitForValue(
      cdp,
      `document.getElementById("toast").textContent.includes("已经收藏过")`,
      "duplicate favorite feedback",
    );

    await switchChatMode(cdp, "offline");
    await longPressMessage(cdp, "favorite-assistant-offline", 104);
    await clickMessageAction(cdp, "favorite");
    records = await loadFavorites(cdp);
    const offlineFavorite = records.find(
      (record) => record.messageId === "favorite-assistant-offline",
    );
    assert.ok(offlineFavorite, "offline message should be favorited");
    assert.equal(offlineFavorite.chatMode, "offline");
    assert.equal(offlineFavorite.bubbleIndex, null);
    assert.equal(
      offlineFavorite.content,
      "OFFLINE FIRST LINE\nOFFLINE SECOND LINE",
    );

    await switchChatMode(cdp, "online");
    await longPressMessage(cdp, "favorite-user-online", 105);
    await clickMessageAction(cdp, "delete");
    await waitForValue(
      cdp,
      `!document.querySelector(
        '.chat-mode-page.is-active .message-row[data-message-id="favorite-user-online"]'
      )`,
      "source message deletion",
    );
    records = await loadFavorites(cdp);
    assert.equal(
      records.some(
        (record) => record.messageId === "favorite-user-online",
      ),
      true,
      "favorite must survive source message deletion",
    );

    await goHome(cdp);
    await openFavorites(cdp);
    await waitForValue(
      cdp,
      `document.querySelectorAll(".favorite-card").length === 3`,
      "favorite cards",
    );
    assert.equal(
      await cdp.evaluate(
        `document.getElementById("favorites-count").textContent.trim()`,
      ),
      "3 条",
    );
    assert.equal(
      await cdp.evaluate(
        `[...document.querySelectorAll(".favorites-character-group")].length`,
      ),
      1,
    );

    await reloadApp(cdp);
    await openFavorites(cdp);
    await waitForValue(
      cdp,
      `document.querySelectorAll(".favorite-card").length === 3`,
      "favorites after reload",
    );

    records = await loadFavorites(cdp);
    const removable = records.find(
      (record) => record.messageId === "favorite-user-online",
    );
    assert.ok(removable, "user favorite should still exist after reload");
    await cdp.evaluate(`
      document.querySelector(
        '[data-favorite-record-id="${removable.id}"]'
      ).click()
    `);
    await waitForValue(
      cdp,
      `document.querySelectorAll(".favorite-card").length === 2`,
      "favorite removal",
    );
    records = await loadFavorites(cdp);
    assert.equal(records.length, 2);
    assert.equal(
      records.some((record) => record.id === removable.id),
      false,
    );

    await setViewport(cdp, 320, 720);
    await cdp.evaluate(`document.getElementById("favorites-back").click()`);
    await waitForView(cdp, "home-view", "home before narrow chat");
    await openCharacterChat(cdp, "favorite-primary-role");
    await switchChatMode(cdp, "online");
    await longPressMessage(cdp, "favorite-assistant-online", 106, 1);
    const narrowLayout = await cdp.evaluate(`
      (() => {
        const screen = document.querySelector(".phone-screen").getBoundingClientRect();
        const rail = document.querySelector(
          ".chat-message-actions-rail"
        ).getBoundingClientRect();
        return {
          railInside:
            rail.left >= screen.left - 1 &&
            rail.right <= screen.right + 1 &&
            rail.top >= screen.top - 1 &&
            rail.bottom <= screen.bottom + 1,
          noHorizontalOverflow:
            document.documentElement.scrollWidth <= window.innerWidth + 1,
          rail: {
            left: rail.left,
            right: rail.right,
            top: rail.top,
            bottom: rail.bottom
          },
          screen: {
            left: screen.left,
            right: screen.right,
            top: screen.top,
            bottom: screen.bottom
          }
        };
      })()
    `);
    assert.equal(narrowLayout.railInside, true);
    assert.equal(narrowLayout.noHorizontalOverflow, true);
    await captureScreenshot(cdp, "chat-actions-320x720.png");
    await cdp.evaluate(
      `window.PocketLabChatMessageActions.close({ force: true })`,
    );

    await goHome(cdp);
    await openFavorites(cdp);
    const favoritesNarrowLayout = await cdp.evaluate(`
      (() => ({
        noHorizontalOverflow:
          document.documentElement.scrollWidth <= window.innerWidth + 1,
        cardsInside:
          [...document.querySelectorAll(".favorite-card")].every((card) => {
            const rect = card.getBoundingClientRect();
            return rect.left >= 0 && rect.right <= window.innerWidth + 1;
          })
      }))()
    `);
    assert.equal(favoritesNarrowLayout.noHorizontalOverflow, true);
    assert.equal(favoritesNarrowLayout.cardsInside, true);
    await captureScreenshot(cdp, "favorites-320x720.png");

    await setViewport(cdp, 390, 844);
    await sleep(150);
    await captureScreenshot(cdp, "favorites-390x844.png");

    await setViewport(cdp, 1280, 900, false);
    await sleep(150);
    const desktopLayout = await cdp.evaluate(`
      (() => ({
        noHorizontalOverflow:
          document.documentElement.scrollWidth <= window.innerWidth + 1,
        cardsInside:
          [...document.querySelectorAll(".favorite-card")].every((card) => {
            const phone = document.querySelector(".phone-screen").getBoundingClientRect();
            const rect = card.getBoundingClientRect();
            return rect.left >= phone.left && rect.right <= phone.right + 1;
          })
      }))()
    `);
    assert.equal(desktopLayout.noHorizontalOverflow, true);
    assert.equal(desktopLayout.cardsInside, true);
    await captureScreenshot(cdp, "favorites-desktop-1280x900.png");

    await cdp.send("Page.navigate", {
      url: `http://127.0.0.1:${serverPort}/`,
    });
    await waitForAppReady(cdp);
    await unlockApp(cdp);
    await cdp.evaluate(`
      (async () => {
        await window.PocketLabStorage.deleteCharacter("favorite-primary-role");
      })()
    `);
    await openFavorites(cdp);
    await waitForValue(
      cdp,
      `document.querySelectorAll(".favorites-character-group").length === 0`,
      "empty favorites after character cascade",
    );
    records = await loadFavorites(cdp);
    assert.equal(records.length, 0);

    assert.deepEqual(
      cdp.runtimeExceptions,
      [],
      `browser runtime exceptions: ${cdp.runtimeExceptions.join("\n")}`,
    );
    console.log(
      "Chat favorites browser tests passed: whole message, selected online bubble, offline message, duplicate guard, persistence, source deletion, removal, character cascade, and 320/390/desktop layout.",
    );
  } finally {
    cdp?.close();
    if (chromeProcess && !chromeProcess.killed) {
      chromeProcess.kill();
    }
    await new Promise((resolve) => staticServer.close(resolve));
    fs.rmSync(profileDirectory, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 100,
    });
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
