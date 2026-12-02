"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(ROOT, "work", "chat-message-delete");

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

  let releaseStream = null;
  const streamGate = new Promise((resolve) => {
    releaseStream = resolve;
  });
  const testState = {
    streamRequests: 0,
    releaseStream: () => releaseStream()
  };
  window.__chatMessageDeleteTest = testState;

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
        service: "chat-message-delete-browser-test"
      });
    }
    if (url.pathname === "/api/chat-stream") {
      testState.streamRequests += 1;
      await streamGate;
      const encoder = new TextEncoder();
      const reply =
        "<emotion>calm</emotion>" +
        "<speech>Generated reply for deletion lock test.</speech>" +
        "<thought>This should remain hidden.</thought>";
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              "data: " +
                JSON.stringify({ type: "delta", text: reply }) +
                "\\n\\n"
            )
          );
          controller.enqueue(encoder.encode('data: {"type":"done"}\\n\\n'));
          controller.close();
        }
      });
      return new Response(body, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-store"
        }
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
    deviceScaleFactor: 2,
    mobile,
  });
  await sleep(180);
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

async function waitForAppReady(cdp) {
  await waitForValue(
    cdp,
    `window.PocketLabStorage &&
      window.PocketLabChatMessageActions &&
      document.documentElement.dataset.pocketLabReady === "true" &&
      document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
    "app initialization",
    30000,
  );
}

async function openCharacterChat(cdp, characterId) {
  await cdp.evaluate(`document.getElementById("open-chat-app").click()`);
  await waitForValue(
    cdp,
    `document.getElementById("character-list-view").classList.contains("is-active")`,
    "character list",
  );
  await waitForValue(
    cdp,
    `Boolean(document.querySelector('#character-list [data-character-id="${characterId}"]'))`,
    "character row",
  );
  await cdp.evaluate(
    `document.querySelector('#character-list [data-character-id="${characterId}"]').click()`,
  );
  await waitForValue(
    cdp,
    `(() => {
      const chatView = document.getElementById("chat-view");
      const transform = getComputedStyle(chatView).transform;
      return chatView.classList.contains("is-active") &&
        !document.querySelector(".view.is-active.is-app-opening") &&
        (transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)");
    })()`,
    "character chat",
  );
}

async function reloadAndOpenChat(cdp, characterId) {
  await cdp.evaluate(`window.__messageDeleteReloadMarker = true`);
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitForValue(
    cdp,
    `!window.__messageDeleteReloadMarker &&
      document.documentElement.dataset.pocketLabReady === "true" &&
      document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
    "reload",
    30000,
  );
  await unlockApp(cdp);
  await openCharacterChat(cdp, characterId);
}

async function longPressMessage(
  cdp,
  messageId,
  pointerId = 41,
  expectOpen = true,
  partIndex = null,
) {
  const point = await cdp.evaluate(`
    (async () => {
      const row = [...document.querySelectorAll(
        ".chat-mode-page.is-active .message-row[data-message-id]"
      )].find((item) => item.dataset.messageId === ${JSON.stringify(messageId)});
      if (!row) {
        throw new Error(
          "Message row not found: ${messageId} | " +
          JSON.stringify({
            currentMode:
              document.querySelector("#chat-mode-switch [data-chat-mode]")
                ?.dataset.chatMode || "",
            online: {
              active:
                document.getElementById("chat-online-page")
                  ?.classList.contains("is-active"),
              hidden: document.getElementById("chat-online-page")?.hidden,
              ids: [
                ...document.querySelectorAll(
                  "#chat-message-list-online .message-row[data-message-id]"
                )
              ].map((item) => item.dataset.messageId)
            },
            offline: {
              active:
                document.getElementById("chat-offline-page")
                  ?.classList.contains("is-active"),
              hidden: document.getElementById("chat-offline-page")?.hidden,
              ids: [
                ...document.querySelectorAll(
                  "#chat-message-list-offline .message-row[data-message-id]"
                )
              ].map((item) => item.dataset.messageId)
            }
          })
        );
      }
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
          "Message part not found: ${messageId} / ${partIndex} | " +
          JSON.stringify({
            parts: targets.map((item) => ({
              index: item.dataset.messagePartIndex ?? null,
              text: item.textContent.trim()
            }))
          })
        );
      }
      const rect = target.getBoundingClientRect();
      const clientX = rect.left + Math.min(rect.width / 2, 40);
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
      return { clientX, clientY, target: target.className };
    })()
  `);
  assert.ok(point.target);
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
  if (expectOpen) {
    await waitForValue(
      cdp,
      `!document.querySelector(".chat-message-actions-layer").hidden`,
      `message actions for ${messageId}`,
    );
  }
}

async function contextMenuMessage(cdp, messageId, partIndex = null) {
  await cdp.evaluate(`
    (() => {
      const row = [...document.querySelectorAll(
        ".chat-mode-page.is-active .message-row[data-message-id]"
      )].find((item) => item.dataset.messageId === ${JSON.stringify(messageId)});
      if (!row) throw new Error("Message row not found: ${messageId}");
      const targets = [...row.querySelectorAll("[data-chat-message-target]")];
      const target = ${JSON.stringify(partIndex)} === null
        ? targets[0]
        : targets.find(
            (item) =>
              Number(item.dataset.messagePartIndex) === ${JSON.stringify(partIndex)}
          );
      if (!target) throw new Error("Message part not found: ${messageId}");
      target.dispatchEvent(new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: 80,
        clientY: 120
      }));
    })()
  `);
  await waitForValue(
    cdp,
    `!document.querySelector(".chat-message-actions-layer").hidden`,
    `context menu actions for ${messageId}`,
  );
}

async function chooseMessageAction(cdp, action) {
  const selector = `.chat-message-actions-layer [data-chat-message-action='${action}']`;
  await cdp.evaluate(`
    (() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      if (!button) throw new Error("Message action not found: ${action}");
      button.click();
    })()
  `);
}

async function waitForActionsClosed(cdp) {
  await waitForValue(
    cdp,
    `document.querySelector(".chat-message-actions-layer").hidden &&
      document.querySelector(".chat-message-actions-layer").getAttribute("aria-hidden") === "true"`,
    "message actions closed",
  );
}

async function confirmDeleteCurrentMessage(cdp) {
  await chooseMessageAction(cdp, "delete");
  await waitForActionsClosed(cdp);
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
        "${expectedMode}" &&
      document.getElementById("chat-${expectedMode}-page").classList.contains("is-active")`,
    `${expectedMode} chat mode`,
  );
}

async function run() {
  const staticServer = createStaticServer();
  const serverPort = await listen(staticServer);
  const profileDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "pocketlab-message-delete-"),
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
      {
        stdio: "ignore",
        windowsHide: true,
      },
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

    const url = `http://127.0.0.1:${serverPort}/`;
    await cdp.send("Page.navigate", { url });
    await waitForAppReady(cdp);
    await unlockApp(cdp);

    const seed = await cdp.evaluate(`
      (async () => {
        await window.PocketLabStorage.open();
        const characters = await window.PocketLabStorage.listCharacters();
        if (!characters.length) throw new Error("No character available");
        const primaryId = characters[0].id;
        const otherRoleId = "message-delete-other-role";
        await window.PocketLabStorage.saveCharacter({
          id: otherRoleId,
          name: "Message Delete Other Role",
          persona: "Isolation check"
        });
        const messages = [
          {
            id: "online-user-delete",
            role: "user",
            content: "ONLINE USER UNIQUE DELETE TOKEN",
            chatMode: "online",
            createdAt: 1764630001000,
            order: 0
          },
          {
            id: "online-assistant-keep",
            role: "assistant",
            content: "ONLINE ASSISTANT KEPT TOKEN",
            chatMode: "online",
            createdAt: 1764630002000,
            order: 1
          },
          {
            id: "online-user-keep",
            role: "user",
            content: "ONLINE USER KEPT TOKEN",
            chatMode: "online",
            createdAt: 1764630003000,
            order: 2
          },
          {
            id: "online-assistant-part-delete",
            role: "assistant",
            content: "PART ONE KEPT\\nPART TWO DELETE\\nPART THREE KEPT",
            speech: "PART ONE KEPT\\nPART TWO DELETE\\nPART THREE KEPT",
            emotion: "平静",
            thought: "只删除中间这条气泡",
            replyLines: [
              "PART ONE KEPT",
              "PART TWO DELETE",
              "PART THREE KEPT"
            ],
            maxConsecutiveMessages: 3,
            chatMode: "online",
            createdAt: 1764630003500,
            order: 3
          },
          {
            id: "online-assistant-delete",
            role: "assistant",
            content: "ONLINE ASSISTANT UNIQUE DELETE TOKEN",
            chatMode: "online",
            createdAt: 1764630004000,
            order: 4
          },
          {
            id: "offline-user-delete",
            role: "user",
            content: "OFFLINE USER UNIQUE DELETE TOKEN",
            chatMode: "offline",
            createdAt: 1764630005000,
            order: 5
          },
          {
            id: "offline-assistant-keep",
            role: "assistant",
            content: "OFFLINE ASSISTANT KEPT TOKEN",
            chatMode: "offline",
            createdAt: 1764630006000,
            order: 6
          },
          {
            id: "offline-user-keep",
            role: "user",
            content: "OFFLINE USER KEPT TOKEN",
            chatMode: "offline",
            createdAt: 1764630007000,
            order: 7
          },
          {
            id: "offline-assistant-delete",
            role: "assistant",
            content: "OFFLINE ASSISTANT UNIQUE DELETE TOKEN",
            chatMode: "offline",
            createdAt: 1764630008000,
            order: 8
          }
        ];
        await window.PocketLabStorage.saveMessagesForCharacter(
          primaryId,
          messages
        );
        await window.PocketLabStorage.saveMessagesForCharacter(
          otherRoleId,
          [{
            id: "other-role-message-keep",
            role: "assistant",
            content: "OTHER ROLE KEPT TOKEN",
            chatMode: "online",
            createdAt: 1764630009000,
            order: 0
          }]
        );
        window.PocketLabSettings.saveActiveCharacterId(primaryId);
        return { primaryId, otherRoleId };
      })()
    `);
    assert.ok(seed.primaryId);

    await reloadAndOpenChat(cdp, seed.primaryId);
    await switchChatMode(cdp, "online");

    let onlineRowCount = await cdp.evaluate(
      `document.querySelectorAll(
        "#chat-message-list-online .message-row[data-message-id]"
      ).length`,
    );
    assert.equal(onlineRowCount, 5);

    await longPressMessage(cdp, "online-user-delete", 51);
    await waitForValue(
      cdp,
      `(() => {
        const layer = document.querySelector(".chat-message-actions-layer");
        const button = layer?.querySelector(
          "[data-chat-message-action='delete']"
        );
        const target = document.querySelector(
          ".message-row[data-message-id='online-user-delete'] " +
          "[data-chat-message-target].is-message-action-active"
        );
        if (!layer || !button || !target) return false;
        const buttonRect = button.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const layerRect = layer.getBoundingClientRect();
        return (
          !layer.hidden &&
          buttonRect.width > 0 &&
          buttonRect.height > 0 &&
          buttonRect.left >= targetRect.right - 1 &&
          buttonRect.right <= layerRect.right + 1
        );
      })()`,
      "inline delete button position",
    );
    const firstPanel = await cdp.evaluate(`
      (() => {
        const layer = document.querySelector(".chat-message-actions-layer");
        const button = layer.querySelector(
          "[data-chat-message-action='delete']"
        );
        const buttonRect = button.getBoundingClientRect();
        const layerRect = layer.getBoundingClientRect();
        const target = document.querySelector(
          ".message-row[data-message-id='online-user-delete'] " +
          "[data-chat-message-target].is-message-action-active"
        );
        const targetRect = target.getBoundingClientRect();
        return {
          open: !layer.hidden,
          sheetCount:
            layer.querySelectorAll(".chat-message-actions-sheet").length,
          buttonCount: layer.querySelectorAll("button").length,
          buttonLabel: button.getAttribute("aria-label"),
          buttonText: button.textContent.trim(),
          buttonHasIcon: Boolean(button.querySelector("svg")),
          buttonSize: {
            width: buttonRect.width,
            height: buttonRect.height
          },
          buttonRightOfBubble: buttonRect.left >= targetRect.right - 1,
          withinPhoneScreen:
            buttonRect.left >= layerRect.left - 1 &&
            buttonRect.right <= layerRect.right + 1 &&
            buttonRect.top >= layerRect.top - 1 &&
            buttonRect.bottom <= layerRect.bottom + 1,
          rowSelected:
            document.querySelector(
              ".message-row[data-message-id='online-user-delete']"
            )?.classList.contains("has-inline-message-delete") || false,
          activeBubble:
            document.querySelector(
              ".message-row[data-message-id='online-user-delete'] " +
              ".message-bubble.is-message-action-active"
            )?.textContent.trim() || ""
        };
      })()
    `);
    assert.equal(firstPanel.open, true);
    assert.equal(firstPanel.sheetCount, 0);
    assert.equal(firstPanel.buttonCount, 1);
    assert.equal(firstPanel.buttonText, "");
    assert.equal(firstPanel.buttonHasIcon, true);
    assert.ok(firstPanel.buttonLabel.length > 0);
    assert.ok(firstPanel.buttonSize.width >= 30);
    assert.ok(firstPanel.buttonSize.height >= 30);
    assert.equal(firstPanel.buttonRightOfBubble, true);
    assert.equal(firstPanel.withinPhoneScreen, true);
    assert.equal(firstPanel.rowSelected, true);
    assert.equal(firstPanel.activeBubble, "ONLINE USER UNIQUE DELETE TOKEN");
    const mobileScreenshot = await captureScreenshot(
      cdp,
      "message-actions-390x844.png",
    );

    await cdp.evaluate(`
      document.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true
      }))
    `);
    await waitForActionsClosed(cdp);
    assert.equal(
      await cdp.evaluate(
        `Boolean(document.querySelector(
          ".message-row[data-message-id='online-user-delete']"
        ))`,
      ),
      true,
    );

    await longPressMessage(cdp, "online-user-delete", 52);
    await confirmDeleteCurrentMessage(cdp);
    await waitForValue(
      cdp,
      `!document.querySelector(
        ".message-row[data-message-id='online-user-delete']"
      )`,
      "online user message removed",
    );

    const partCountBeforeDelete = await cdp.evaluate(`
      document.querySelectorAll(
        ".message-row[data-message-id='online-assistant-part-delete'] " +
        "[data-chat-message-target]"
      ).length
    `);
    assert.equal(partCountBeforeDelete, 3);

    await longPressMessage(
      cdp,
      "online-assistant-part-delete",
      53,
      true,
      1,
    );
    const selectedPartState = await cdp.evaluate(`
      (() => {
        const row = document.querySelector(
          ".message-row[data-message-id='online-assistant-part-delete']"
        );
        const parts = [...row.querySelectorAll("[data-chat-message-target]")];
        const activePart = parts.find((part) =>
          part.classList.contains("is-message-action-active")
        );
        const button = document.querySelector(
          ".chat-message-actions-layer " +
          "[data-chat-message-action='delete']"
        );
        const activePartRect = activePart?.getBoundingClientRect();
        const buttonRect = button?.getBoundingClientRect();
        return {
          rowSelected: row.classList.contains("has-inline-message-delete"),
          activePartIndexes: parts
            .filter((part) =>
              part.classList.contains("is-message-action-active")
            )
            .map((part) => Number(part.dataset.messagePartIndex)),
          texts: parts.map((part) => part.textContent.trim()),
          buttonRightOfSelectedPart:
            Boolean(activePartRect && buttonRect) &&
            buttonRect.left >= activePartRect.right - 1
        };
      })()
    `);
    assert.equal(selectedPartState.rowSelected, true);
    assert.deepEqual(selectedPartState.activePartIndexes, [1]);
    assert.equal(selectedPartState.buttonRightOfSelectedPart, true);
    assert.deepEqual(selectedPartState.texts, [
      "PART ONE KEPT",
      "PART TWO DELETE",
      "PART THREE KEPT",
    ]);
    await captureScreenshot(cdp, "single-bubble-action-390x844.png");

    await confirmDeleteCurrentMessage(cdp);
    await waitForValue(
      cdp,
      `document.querySelectorAll(
        ".message-row[data-message-id='online-assistant-part-delete'] " +
        "[data-chat-message-target]"
      ).length === 2`,
      "single assistant bubble removed",
    );
    const partialDeleteState = await cdp.evaluate(`
      (async () => {
        const row = document.querySelector(
          ".message-row[data-message-id='online-assistant-part-delete']"
        );
        const messages = await window.PocketLabStorage.getMessages(
          ${JSON.stringify(seed.primaryId)}
        );
        const stored = messages.find(
          (message) => message.id === "online-assistant-part-delete"
        );
        return {
          rowPresent: Boolean(row),
          texts: [
            ...row.querySelectorAll("[data-chat-message-target]")
          ].map((part) => part.textContent.trim()),
          persisted: stored
            ? {
                content: stored.content,
                speech: stored.speech,
                replyLines: stored.replyLines,
                emotion: stored.emotion,
                thought: stored.thought
              }
            : null
        };
      })()
    `);
    assert.equal(partialDeleteState.rowPresent, true);
    assert.deepEqual(partialDeleteState.texts, [
      "PART ONE KEPT",
      "PART THREE KEPT",
    ]);
    assert.deepEqual(partialDeleteState.persisted?.replyLines, [
      "PART ONE KEPT",
      "PART THREE KEPT",
    ]);
    assert.equal(
      partialDeleteState.persisted?.content,
      "PART ONE KEPT\nPART THREE KEPT",
    );
    assert.equal(
      partialDeleteState.persisted?.speech,
      "PART ONE KEPT\nPART THREE KEPT",
    );
    assert.equal(partialDeleteState.persisted?.emotion, "平静");
    assert.equal(partialDeleteState.persisted?.thought, "只删除中间这条气泡");

    await longPressMessage(cdp, "online-assistant-delete", 53);
    await waitForValue(
      cdp,
      `!document.querySelector(".chat-message-actions-layer").hidden &&
        Boolean(document.querySelector(
          ".chat-message-actions-layer " +
          "[data-chat-message-action='delete']"
        ))`,
      "assistant inline delete button",
    );
    await cdp.evaluate(`
      document.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true
      }))
    `);
    await waitForActionsClosed(cdp);
    assert.equal(
      await cdp.evaluate(
        `Boolean(document.querySelector(
          ".message-row[data-message-id='online-assistant-delete']"
        ))`,
      ),
      true,
    );

    await longPressMessage(cdp, "online-assistant-delete", 54);
    await confirmDeleteCurrentMessage(cdp);
    await waitForValue(
      cdp,
      `!document.querySelector(
        ".message-row[data-message-id='online-assistant-delete']"
      )`,
      "online assistant message removed",
    );

    await switchChatMode(cdp, "offline");
    assert.equal(
      await cdp.evaluate(
        `document.querySelectorAll(
          "#chat-message-list-offline .message-row[data-message-id]"
        ).length`,
      ),
      4,
    );

    await longPressMessage(cdp, "offline-user-delete", 55);
    await confirmDeleteCurrentMessage(cdp);
    await waitForValue(
      cdp,
      `!document.querySelector(
        ".message-row[data-message-id='offline-user-delete']"
      )`,
      "offline user message removed",
    );

    await sleep(950);
    await contextMenuMessage(cdp, "offline-assistant-delete");
    await cdp.evaluate(`
      document.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true
      }))
    `);
    await waitForActionsClosed(cdp);
    assert.equal(
      await cdp.evaluate(
        `document.querySelectorAll(
          "#chat-message-list-offline .message-row[data-message-id]"
        ).length`,
      ),
      3,
    );

    await contextMenuMessage(cdp, "offline-assistant-delete");
    await confirmDeleteCurrentMessage(cdp);
    await waitForValue(
      cdp,
      `!document.querySelector(
        ".message-row[data-message-id='offline-assistant-delete']"
      )`,
      "offline assistant message removed",
    );

    await switchChatMode(cdp, "online");
    const beforeFailureIds = await cdp.evaluate(`
      (async () => {
        const messages = await window.PocketLabStorage.getMessages(
          ${JSON.stringify(seed.primaryId)}
        );
        return messages.map((message) => message.id);
      })()
    `);
    assert.ok(beforeFailureIds.includes("online-assistant-keep"));

    await cdp.evaluate(`
      (() => {
        const storage = window.PocketLabStorage;
        const original = storage.saveMessagesForCharacter;
        storage.saveMessagesForCharacter = async () => {
          storage.saveMessagesForCharacter = original;
          throw new Error("Synthetic message save failure");
        };
      })()
    `);
    await longPressMessage(cdp, "online-assistant-keep", 56);
    await confirmDeleteCurrentMessage(cdp);
    await waitForValue(
      cdp,
      `Boolean(document.querySelector(
        ".message-row[data-message-id='online-assistant-keep']"
      ))`,
      "failed deletion rollback",
    );
    const rollbackState = await cdp.evaluate(`
      (async () => {
        const messages = await window.PocketLabStorage.getMessages(
          ${JSON.stringify(seed.primaryId)}
        );
        return {
          persisted: messages.some(
            (message) => message.id === "online-assistant-keep"
          ),
          toast: document.getElementById("toast").textContent.trim(),
          layerHidden:
            document.querySelector(".chat-message-actions-layer").hidden
        };
      })()
    `);
    assert.equal(rollbackState.persisted, true);
    assert.ok(rollbackState.toast.length > 0);
    assert.equal(rollbackState.layerHidden, true);

    await cdp.evaluate(`
      (() => {
        const input = document.getElementById("chat-input");
        input.value = "Pending reply deletion lock test";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("chat-form").requestSubmit();
      })()
    `);
    await waitForValue(
      cdp,
      `!document.getElementById("reply-pending-batch").classList.contains("is-hidden")`,
      "pending chat message",
    );
    await cdp.evaluate(
      `document.getElementById("reply-pending-batch").click()`,
    );
    await waitForValue(
      cdp,
      `!document.getElementById("chat-reply-status").classList.contains("is-hidden") &&
        Boolean(document.querySelector(".chat-typing-row"))`,
      "pending model reply",
    );

    await longPressMessage(cdp, "online-user-keep", 57, false);
    await sleep(120);
    const lockedDelete = await cdp.evaluate(`
      (() => ({
        layerHidden:
          document.querySelector(".chat-message-actions-layer").hidden,
        toast: document.getElementById("toast").textContent.trim(),
        rowStillPresent: Boolean(document.querySelector(
          ".message-row[data-message-id='online-user-keep']"
        ))
      }))()
    `);
    assert.equal(lockedDelete.layerHidden, true);
    assert.ok(lockedDelete.toast.length > 0);
    assert.equal(lockedDelete.rowStillPresent, true);

    await cdp.evaluate(`window.__chatMessageDeleteTest.releaseStream()`);
    await waitForValue(
      cdp,
      `document.getElementById("chat-reply-status").classList.contains("is-hidden")`,
      "model reply completion",
      30000,
    );

    await reloadAndOpenChat(cdp, seed.primaryId);
    const onlineAfterReload = await cdp.evaluate(`
      (() => ({
        ids: [
          ...document.querySelectorAll(
            "#chat-message-list-online .message-row[data-message-id]"
          )
        ].map((row) => row.dataset.messageId),
        partTexts: [
          ...document.querySelectorAll(
            ".message-row[data-message-id='online-assistant-part-delete'] " +
            "[data-chat-message-target]"
          )
        ].map((part) => part.textContent.trim())
      }))()
    `);
    assert.equal(onlineAfterReload.ids.includes("online-user-delete"), false);
    assert.equal(
      onlineAfterReload.ids.includes("online-assistant-delete"),
      false,
    );
    assert.ok(onlineAfterReload.ids.includes("online-user-keep"));
    assert.ok(onlineAfterReload.ids.includes("online-assistant-keep"));
    assert.ok(
      onlineAfterReload.ids.includes("online-assistant-part-delete"),
    );
    assert.deepEqual(onlineAfterReload.partTexts, [
      "PART ONE KEPT",
      "PART THREE KEPT",
    ]);

    await switchChatMode(cdp, "offline");
    const offlineAfterReload = await cdp.evaluate(`
      (() => ({
        ids: [
          ...document.querySelectorAll(
            "#chat-message-list-offline .message-row[data-message-id]"
          )
        ].map((row) => row.dataset.messageId)
      }))()
    `);
    assert.equal(offlineAfterReload.ids.includes("offline-user-delete"), false);
    assert.equal(
      offlineAfterReload.ids.includes("offline-assistant-delete"),
      false,
    );
    assert.ok(offlineAfterReload.ids.includes("offline-user-keep"));
    assert.ok(offlineAfterReload.ids.includes("offline-assistant-keep"));

    const persistedRoles = await cdp.evaluate(`
      (async () => {
        const primaryMessages = await window.PocketLabStorage.getMessages(
          ${JSON.stringify(seed.primaryId)}
        );
        const otherMessages = await window.PocketLabStorage.getMessages(
          ${JSON.stringify(seed.otherRoleId)}
        );
        return {
          primaryIds: primaryMessages.map((message) => message.id),
          otherIds: otherMessages.map((message) => message.id)
        };
      })()
    `);
    for (const deletedId of [
      "online-user-delete",
      "online-assistant-delete",
      "offline-user-delete",
      "offline-assistant-delete",
    ]) {
      assert.equal(persistedRoles.primaryIds.includes(deletedId), false);
    }
    assert.ok(persistedRoles.otherIds.includes("other-role-message-keep"));

    await cdp.evaluate(`
      (() => {
        document.getElementById("character-actions-button").click();
        document.getElementById("open-character-history-search-page").click();
      })()
    `);
    await waitForValue(
      cdp,
      `!document.getElementById("character-history-page").classList.contains("is-hidden") &&
        document.getElementById("character-history-search-status").dataset.state === "idle"`,
      "chat history search page",
    );
    await cdp.evaluate(`
      (() => {
        const input = document.getElementById("character-history-search-input");
        input.value = "ONLINE USER UNIQUE DELETE TOKEN";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("character-history-search-form").requestSubmit();
      })()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("character-history-search-status").dataset.state === "empty"`,
      "deleted message search result",
    );
    const searchState = await cdp.evaluate(`
      (() => ({
        state: document.getElementById("character-history-search-status").dataset.state,
        resultCount:
          document.querySelectorAll(".chat-history-search-result").length
      }))()
    `);
    assert.equal(searchState.resultCount, 0);
    assert.notEqual(searchState.state, "ready");
    await cdp.evaluate(`
      document.getElementById("character-history-search-input").dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true
        })
      )
    `);
    await waitForValue(
      cdp,
      `document.getElementById("character-history-page").classList.contains("is-hidden")`,
      "chat history search close",
    );

    const screenshots = [mobileScreenshot];
    for (const [width, height, mobile] of [
      [1280, 900, false],
      [320, 568, true],
    ]) {
      await setViewport(cdp, width, height, mobile);
      await switchChatMode(cdp, "online");
      await longPressMessage(
        cdp,
        "online-assistant-keep",
        60 + width,
      );
      await waitForValue(
        cdp,
        `(() => {
          const layer = document.querySelector(".chat-message-actions-layer");
          const button = layer?.querySelector(
            "[data-chat-message-action='delete']"
          );
          const row = document.querySelector(
            ".message-row[data-message-id='online-assistant-keep']"
          );
          const target = row?.querySelector(
            "[data-chat-message-target].is-message-action-active"
          );
          if (!layer || !button || !target) return false;
          const buttonRect = button.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          return (
            !layer.hidden &&
            buttonRect.width > 0 &&
            buttonRect.height > 0 &&
            buttonRect.left >= targetRect.right - 1
          );
        })()`,
        `${width}px inline delete position`,
      );
      const layout = await cdp.evaluate(`
        (() => {
          const layer = document.querySelector(".chat-message-actions-layer");
          const button = layer.querySelector(
            "[data-chat-message-action='delete']"
          );
          const layerRect = layer.getBoundingClientRect();
          const buttonRect = button.getBoundingClientRect();
          const row = document.querySelector(
            ".message-row[data-message-id='online-assistant-keep']"
          );
          const targets = [...row.querySelectorAll(
            "[data-chat-message-target]"
          )];
          const activeTarget = targets.find((target) =>
            target.classList.contains("is-message-action-active")
          );
          const targetRect = activeTarget.getBoundingClientRect();
          return {
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            buttonCount: layer.querySelectorAll("button").length,
            sheetCount:
              layer.querySelectorAll(".chat-message-actions-sheet").length,
            activeTargetCount: targets.filter((target) =>
              target.classList.contains("is-message-action-active")
            ).length,
            buttonUsable:
              !button.disabled &&
              buttonRect.width > 0 &&
              buttonRect.height > 0,
            buttonRightOfTarget:
              buttonRect.left >= targetRect.right - 1,
            withinPhoneScreen:
              buttonRect.left >= layerRect.left - 1 &&
              buttonRect.right <= layerRect.right + 1 &&
              buttonRect.top >= layerRect.top - 1 &&
              buttonRect.bottom <= layerRect.bottom + 1
          };
        })()
      `);
      assert.equal(layout.viewportWidth, width);
      assert.ok(layout.documentWidth <= width + 1);
      assert.equal(layout.buttonCount, 1);
      assert.equal(layout.sheetCount, 0);
      assert.equal(layout.activeTargetCount, 1);
      assert.equal(layout.buttonUsable, true);
      assert.equal(layout.buttonRightOfTarget, true);
      assert.equal(layout.withinPhoneScreen, true);
      screenshots.push(
        await captureScreenshot(
          cdp,
          width === 320
            ? "inline-delete-320x568.png"
            : "inline-delete-1280x900.png",
        ),
      );
      await cdp.evaluate(`
        document.dispatchEvent(new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true
        }))
      `);
      await waitForActionsClosed(cdp);
    }

    if (cdp.runtimeExceptions.length) {
      throw new Error(
        `Browser runtime errors: ${cdp.runtimeExceptions.join(" | ")}`,
      );
    }

    console.log(
      `Chat message delete browser tests passed. Screenshots: ${screenshots.join(
        ", ",
      )}`,
    );
  } finally {
    try {
      cdp?.close();
    } catch {
      // Best-effort cleanup.
    }
    if (chromeProcess && !chromeProcess.killed) {
      chromeProcess.kill();
    }
    await new Promise((resolve) => staticServer.close(resolve));
    await sleep(150);
    try {
      fs.rmSync(profileDirectory, { recursive: true, force: true });
    } catch {
      // Chrome may still release its profile files after the process exits.
    }
  }
}

run().catch((error) => {
  console.error(error.stack || error.message || String(error));
  process.exitCode = 1;
});
