"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const TEST_FONT_PATH = "C:\\Windows\\Fonts\\arial.ttf";
const ARTIFACT_DIR = path.join(ROOT, "work", "chat-font-browser");
const sleep = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function contentTypeFor(filePath) {
  return (
    {
      ".css": "text/css; charset=utf-8",
      ".html": "text/html; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".png": "image/png",
      ".svg": "image/svg+xml; charset=utf-8",
      ".ttf": "font/ttf",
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
      if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
      }
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        response.writeHead(404);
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
      response.writeHead(500);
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
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}

function createCdpClient(webSocketUrl) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(webSocketUrl);
    const pending = new Map();
    const errors = [];
    let nextId = 0;
    let settled = false;

    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id) {
        const entry = pending.get(message.id);
        if (!entry) return;
        pending.delete(message.id);
        if (message.error) {
          entry.reject(new Error(message.error.message || "CDP error"));
        } else {
          entry.resolve(message.result || {});
        }
        return;
      }
      if (message.method === "Runtime.exceptionThrown") {
        errors.push(
          message.params?.exceptionDetails?.exception?.description ||
            message.params?.exceptionDetails?.text ||
            "Browser runtime exception",
        );
      }
    });
    socket.addEventListener("close", () => {
      for (const entry of pending.values()) {
        entry.reject(new Error("Chrome DevTools WebSocket closed."));
      }
      pending.clear();
    });
    socket.addEventListener("error", () => {
      for (const entry of pending.values()) {
        entry.reject(new Error("Chrome DevTools WebSocket failed."));
      }
      pending.clear();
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
      resolve({ close: () => socket.close(), errors, evaluate, send });
    });
    setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("Timed out connecting to Chrome DevTools."));
    }, 15000);
  });
}

async function waitForValue(cdp, expression, label, timeoutMs = 30000) {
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

async function waitForApp(cdp) {
  await waitForValue(
    cdp,
    `Boolean(
      window.PocketLabStorage &&
      window.PocketLabChatFontLibrary &&
      document.getElementById("bootstrap-status")?.classList.contains("is-hidden")
    )`,
    "app bootstrap",
  );
}

async function unlockPhone(cdp) {
  await cdp.evaluate(`
    document.getElementById("lock-screen").dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        bubbles: true,
        cancelable: true
      })
    )
  `);
  await waitForValue(
    cdp,
    `document.getElementById("lock-screen").classList.contains("is-unlocked")`,
    "phone unlock",
  );
}

async function openChatStyle(cdp) {
  await cdp.evaluate(`document.getElementById("open-settings-app").click()`);
  await waitForValue(
    cdp,
    `document.getElementById("settings-view").classList.contains("is-active")`,
    "settings",
  );
  await cdp.evaluate(
    `document.getElementById("settings-beautify-section").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("beautify-view").classList.contains("is-active")`,
    "beautify",
  );
  await cdp.evaluate(
    `document.querySelector('[data-beautify-main="chat-style"]').click()`,
  );
  await waitForValue(
    cdp,
    `document.querySelector('[data-beautify-page="chat-style"]').hidden === false`,
    "chat style page",
  );
}

async function run() {
  if (!fs.existsSync(CHROME_PATH)) throw new Error("Chrome is unavailable.");
  if (!fs.existsSync(TEST_FONT_PATH)) throw new Error("Arial.ttf is unavailable.");
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

  const server = createStaticServer();
  const serverPort = await listen(server);
  const profileDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "pocketlab-chat-font-"),
  );
  let chromeProcess = null;
  let cdp = null;

  try {
    chromeProcess = spawn(
      CHROME_PATH,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--no-first-run",
        "--disable-background-networking",
        "--remote-debugging-port=0",
        `--user-data-dir=${profileDirectory}`,
        "about:blank",
      ],
      { stdio: "ignore", windowsHide: true },
    );
    const devtoolsFile = path.join(profileDirectory, "DevToolsActivePort");
    await waitForFile(devtoolsFile, 15000);
    const [devtoolsPort] = fs.readFileSync(devtoolsFile, "utf8").trim().split(/\r?\n/);
    let page = null;
    const pageDeadline = Date.now() + 15000;
    while (!page && Date.now() < pageDeadline) {
      try {
        const pages = await fetchJson(
          `http://127.0.0.1:${devtoolsPort}/json/list`,
        );
        page = pages.find((entry) => entry.type === "page");
      } catch {
        await sleep(100);
      }
    }
    if (!page?.webSocketDebuggerUrl) throw new Error("Chrome page unavailable.");

    cdp = await createCdpClient(page.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("DOM.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 430,
      height: 932,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `(() => {
        localStorage.setItem("pocket-lab-lock-password-enabled", "false");
        localStorage.setItem("pocket-lab-connected", "true");
        localStorage.setItem("pocket-lab-active-character-id", "font-role");
      })();`,
    });
    await cdp.send("Page.navigate", {
      url: `http://127.0.0.1:${serverPort}/`,
    });
    await waitForApp(cdp);
    await unlockPhone(cdp);

    const seed = await cdp.evaluate(`(async () => {
      await window.PocketLabStorage.open();
      await window.PocketLabStorage.saveCharacter({
        id: "font-role",
        name: "Font Test",
        persona: "A role used for browser font regression.",
        avatarId: "",
        chatBackgroundImageId: "",
        worldBookId: "",
        selfProfileId: "",
        maxConsecutiveMessages: 1,
        isBlocked: false
      });
      await window.PocketLabStorage.saveMessagesForCharacter("font-role", [{
        id: "font-message",
        characterId: "font-role",
        role: "assistant",
        content: "Custom font test message",
        speech: "Custom font test message",
        emotion: "",
        thought: "",
        chatMode: "online",
        createdAt: Date.now(),
        failed: false,
        retracted: false
      }]);
      return true;
    })()`);
    assert.equal(seed, true);

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForApp(cdp);
    await unlockPhone(cdp);
    await openChatStyle(cdp);
    const controls = await cdp.evaluate(`(() => ({
      hasUrl: Boolean(document.getElementById("font-library-url")),
      hasUpload: Boolean(document.getElementById("font-library-upload")),
      hasFile: Boolean(document.getElementById("font-library-file")),
      hasList: Boolean(document.getElementById("font-library-list")),
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth
    }))()`);
    assert.deepEqual(
      {
        hasUrl: controls.hasUrl,
        hasUpload: controls.hasUpload,
        hasFile: controls.hasFile,
        hasList: controls.hasList,
      },
      { hasUrl: true, hasUpload: true, hasFile: true, hasList: true },
    );
    assert.ok(controls.width <= controls.viewport + 1);

    const documentNode = await cdp.send("DOM.getDocument", {
      depth: -1,
      pierce: true,
    });
    const fileNode = await cdp.send("DOM.querySelector", {
      nodeId: documentNode.root.nodeId,
      selector: "#font-library-file",
    });
    await cdp.send("DOM.setFileInputFiles", {
      nodeId: fileNode.nodeId,
      files: [TEST_FONT_PATH],
    });
    await waitForValue(
      cdp,
      `window.PocketLabChatFontStore.getActiveFont(
        window.PocketLabChatFontLibrary.getData()
      )?.sourceType === "file"`,
      "local font upload",
      30000,
    );
    await waitForValue(
      cdp,
      `getComputedStyle(document.documentElement)
        .getPropertyValue("--chat-custom-font-family").includes("PocketLabUserFont-")`,
      "uploaded font application",
    );

    const stored = await cdp.evaluate(`(async () => {
      const data = await window.PocketLabChatFontStore.load();
      const item = document.querySelector(".font-library-item");
      return {
        count: data.fonts.length,
        active: data.activeFontId,
        value: data.fonts[0]?.value || "",
        format: data.fonts[0]?.format || "",
        itemNameFont: getComputedStyle(
          item.querySelector(".font-library-name")
        ).fontFamily,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    })()`);
    assert.equal(stored.count, 1);
    assert.ok(stored.active);
    assert.equal(stored.format, "ttf");
    assert.ok(stored.value.startsWith("data:font/ttf;base64,"));
    assert.ok(stored.itemNameFont.includes("PocketLabUserFont-"));
    assert.equal(stored.overflow, false);

    await cdp.evaluate(`document.getElementById("beautify-back").click()`);
    await cdp.evaluate(`document.getElementById("beautify-back").click()`);
    await waitForValue(
      cdp,
      `document.getElementById("settings-view").classList.contains("is-active")`,
      "return to settings",
    );
    await cdp.evaluate(`document.getElementById("settings-back").click()`);
    await waitForValue(
      cdp,
      `document.getElementById("home-view").classList.contains("is-active")`,
      "return home",
    );
    await cdp.evaluate(`document.getElementById("open-chat-app").click()`);
    await waitForValue(
      cdp,
      `Boolean(document.querySelector('#character-list [data-character-id="font-role"]'))`,
      "character list",
    );
    await cdp.evaluate(
      `document.querySelector('#character-list [data-character-id="font-role"]').click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("chat-view").classList.contains("is-active")`,
      "chat page",
    );
    const scopedFont = await cdp.evaluate(`(() => {
      const bubble = document.querySelector("#chat-message-list-online .assistant-bubble");
      const sms = document.createElement("div");
      sms.innerHTML = '<div class="sms-message-bubble">SMS</div>';
      document.body.append(sms);
      const moments = document.createElement("div");
      moments.innerHTML = '<div class="moment-text">Moments</div>';
      document.body.append(moments);
      const result = {
        chat: getComputedStyle(bubble).fontFamily,
        sms: getComputedStyle(sms.firstElementChild).fontFamily,
        moments: getComputedStyle(moments.firstElementChild).fontFamily
      };
      sms.remove();
      moments.remove();
      return result;
    })()`);
    assert.ok(scopedFont.chat.includes("PocketLabUserFont-"));
    assert.equal(scopedFont.sms.includes("PocketLabUserFont-"), false);
    assert.equal(scopedFont.moments.includes("PocketLabUserFont-"), false);

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForApp(cdp);
    await unlockPhone(cdp);
    await waitForValue(
      cdp,
      `getComputedStyle(document.documentElement)
        .getPropertyValue("--chat-custom-font-family").includes("PocketLabUserFont-")`,
      "font persistence after reload",
    );

    await openChatStyle(cdp);
    const invalidUrl = await cdp.evaluate(`(async () => {
      document.getElementById("font-library-url").value = "javascript:alert(1)";
      document.getElementById("font-library-import-url").click();
      await new Promise((resolve) => setTimeout(resolve, 100));
      return {
        title: document.getElementById("font-library-status-title").textContent,
        message: document.getElementById("font-library-status-message").textContent
      };
    })()`);
    assert.ok(invalidUrl.title.length > 0);
    assert.ok(invalidUrl.message.length > 0);

    await cdp.evaluate(`document.getElementById("font-library-reset").click()`);
    await waitForValue(
      cdp,
      `window.PocketLabChatFontStore.load().then((data) =>
        data.activeFontId === "" && data.fonts.length === 1
      )`,
      "restore default while retaining font",
    );
    const resetState = await cdp.evaluate(`(() => ({
      variable: getComputedStyle(document.documentElement)
        .getPropertyValue("--chat-custom-font-family"),
      items: document.querySelectorAll(".font-library-item").length
    }))()`);
    assert.equal(resetState.variable, "");
    assert.equal(resetState.items, 1);

    await cdp.evaluate(`document.querySelector(".font-library-delete").click()`);
    await waitForValue(
      cdp,
      `window.PocketLabChatFontStore.load().then((data) => data.fonts.length === 0)`,
      "delete stored font",
    );

    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const desktop = await cdp.evaluate(`(() => ({
      viewport: window.innerWidth,
      width: document.documentElement.scrollWidth,
      visible: document.getElementById("font-library-list").getBoundingClientRect().width > 0
    }))()`);
    assert.ok(desktop.width <= desktop.viewport + 1);
    assert.equal(desktop.visible, true);

    if (cdp.errors.length) {
      throw new Error(`Browser errors: ${cdp.errors.join(" | ")}`);
    }
    console.log(
      "Chat font browser tests passed: upload, Base64 IndexedDB storage, self-styled library names, apply, reload persistence, scope isolation, URL validation, reset, delete, and responsive layout.",
    );
  } finally {
    try {
      cdp?.close();
    } catch {}
    if (chromeProcess && !chromeProcess.killed) chromeProcess.kill();
    await new Promise((resolve) => server.close(resolve));
    await sleep(150);
    try {
      fs.rmSync(profileDirectory, { recursive: true, force: true });
    } catch {}
  }
}

run().catch((error) => {
  console.error(error.stack || error.message || String(error));
  process.exitCode = 1;
});
