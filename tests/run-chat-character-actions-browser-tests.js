"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(ROOT, "work", "chat-character-actions");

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
              `CDP ${entry.method} failed: ${message.error.message || "unknown error"}`,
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

    setTimeout(() => reject(new Error("Timed out connecting to Chrome DevTools.")), 15000);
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
    `Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`,
  );
}

function buildInjectedScript() {
  return `
(() => {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  localStorage.setItem("pocket-lab-lock-password-enabled", "false");
  globalThis.fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string" ? input : input.url,
      location.href
    );
    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({
        ok: true,
        build: "20261201-01",
        service: "character-actions-browser-test"
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return nativeFetch(input, init);
  };
})();
`;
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

async function openCharacterChat(cdp, characterId) {
  await cdp.evaluate(
    `document.getElementById("open-chat-app").click()`,
  );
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
        !document.getElementById("character-actions-button").disabled &&
        !document.querySelector(".view.is-active.is-app-opening") &&
        (transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)");
    })()`,
    "character chat",
  );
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

async function run() {
  const staticServer = createStaticServer();
  const serverPort = await listen(staticServer);
  const profileDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "pocketlab-character-actions-"),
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
    await cdp.send("Log.enable");
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: buildInjectedScript(),
    });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await setViewport(cdp, 390, 844);

    const url = `http://127.0.0.1:${serverPort}/`;
    await cdp.send("Page.navigate", { url });
    await waitForValue(
      cdp,
      `window.PocketLabStorage &&
        document.documentElement.dataset.pocketLabReady === "true" &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
      "app initialization",
      30000,
    );
    await unlockApp(cdp);

    const characterId = await cdp.evaluate(`
      (async () => {
        await window.PocketLabStorage.open();
        const characters = await window.PocketLabStorage.listCharacters();
        if (!characters.length) {
          throw new Error("No character available for browser test");
        }
        return characters[0].id;
      })()
    `);
    assert.ok(characterId);
    await openCharacterChat(cdp, characterId);

    const legacyButtons = await cdp.evaluate(`
      (() => ({
        block: Boolean(document.getElementById("block-character-button")),
        edit: Boolean(document.getElementById("edit-character-button")),
        actionButtons: document.querySelectorAll(
          ".chat-header-actions .chat-header-action-button"
        ).length
      }))()
    `);
    assert.deepEqual(legacyButtons, {
      block: false,
      edit: false,
      actionButtons: 1,
    });

    const firstMenu = await cdp.evaluate(`
      (() => {
        const button = document.getElementById("character-actions-button");
        button.click();
        const menu = document.getElementById("character-actions-menu");
        const rect = menu.getBoundingClientRect();
        return {
          expanded: button.getAttribute("aria-expanded"),
          hidden: menu.hidden,
          labels: [...menu.querySelectorAll("strong")].map((node) =>
            node.textContent.trim()
          ),
          rect: {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight
          },
          layout: {
            documentWidth: document.documentElement.scrollWidth,
            chatWidth: document.getElementById("chat-view").getBoundingClientRect().width,
            header: (() => {
              const value = document.querySelector(".chat-header").getBoundingClientRect();
              return { left: value.left, right: value.right, width: value.width };
            })(),
            shell: (() => {
              const value = document.querySelector(".chat-character-menu-shell")
                .getBoundingClientRect();
              return { left: value.left, right: value.right, width: value.width };
            })(),
            button: (() => {
              const value = button.getBoundingClientRect();
              return { left: value.left, right: value.right, width: value.width };
            })()
          },
          withinViewport:
            rect.left >= -1 &&
            rect.right <= window.innerWidth + 1 &&
            rect.top >= 0 &&
            rect.bottom <= window.innerHeight + 1
        };
      })()
    `);
    assert.equal(firstMenu.expanded, "true");
    assert.equal(firstMenu.hidden, false);
    assert.deepEqual(firstMenu.labels, ["编辑角色", "角色拉黑"]);
    assert.equal(
      firstMenu.withinViewport,
      true,
      JSON.stringify({ rect: firstMenu.rect, layout: firstMenu.layout }),
    );
    const menuScreenshot = await captureScreenshot(
      cdp,
      "character-actions-menu-390x844.png",
    );

    await cdp.evaluate(
      `document.getElementById("open-character-editor-page").click()`,
    );
    await waitForValue(
      cdp,
      `!document.getElementById("character-modal").classList.contains("is-hidden") &&
        document.getElementById("character-modal").classList.contains("character-editor-page")`,
      "character editor page",
    );
    const editorPage = await cdp.evaluate(`
      (() => ({
        title: document.getElementById("character-modal-title").textContent.trim(),
        closeLabel: document.getElementById("close-character-modal")
          .getAttribute("aria-label"),
        fullScreen:
          document.getElementById("character-modal").getBoundingClientRect().height >=
          document.getElementById("chat-view").getBoundingClientRect().height - 1
      }))()
    `);
    assert.equal(editorPage.title, "编辑角色");
    assert.equal(editorPage.closeLabel, "返回角色聊天");
    assert.equal(editorPage.fullScreen, true);
    const editorScreenshot = await captureScreenshot(
      cdp,
      "character-editor-page-390x844.png",
    );

    await cdp.evaluate(`
      (() => {
        const name = document.getElementById("character-name");
        const persona = document.getElementById("character-persona");
        name.value = "三点菜单测试角色";
        name.dispatchEvent(new Event("input", { bubbles: true }));
        if (!persona.value.trim()) {
          persona.value = "这是用于角色操作页面回归测试的人设。";
          persona.dispatchEvent(new Event("input", { bubbles: true }));
        }
        document.getElementById("character-form").requestSubmit();
      })()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("character-modal").classList.contains("is-hidden") &&
        document.getElementById("chat-character-name").textContent.trim() ===
          "三点菜单测试角色"`,
      "character save",
    );
    const savedName = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getCharacter("${characterId}");
        return record?.name || "";
      })()
    `);
    assert.equal(savedName, "三点菜单测试角色");

    await cdp.evaluate(`
      (() => {
        window.__characterBlockEvent = null;
        window.addEventListener(
          "pocketlab:character-blocked",
          (event) => {
            window.__characterBlockEvent = event.detail;
          },
          { once: true }
        );
        document.getElementById("character-actions-button").click();
        document.getElementById("open-character-block-page").click();
      })()
    `);
    await waitForValue(
      cdp,
      `!document.getElementById("character-block-page").classList.contains("is-hidden")`,
      "block page",
    );
    const initialBlockPage = await cdp.evaluate(`
      (() => ({
        name: document.getElementById("character-block-name").textContent.trim(),
        status: document.getElementById("character-block-status").textContent.trim(),
        action: document.getElementById("confirm-character-block-label").textContent.trim()
      }))()
    `);
    assert.equal(initialBlockPage.name, "三点菜单测试角色");
    assert.equal(initialBlockPage.status, "当前可正常聊天");
    assert.equal(initialBlockPage.action, "拉黑这个角色");

    await cdp.evaluate(
      `document.getElementById("confirm-character-block").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("confirm-character-block-label").textContent.trim() === "解除拉黑" &&
        document.getElementById("character-block-status").textContent.includes("已拉黑")`,
      "character block",
    );
    const blockState = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getCharacter("${characterId}");
        return {
          persisted: record?.isBlocked === true,
          eventRoleId: window.__characterBlockEvent?.characterId || "",
          eventName: window.__characterBlockEvent?.characterName || ""
        };
      })()
    `);
    assert.equal(blockState.persisted, true);
    assert.equal(blockState.eventRoleId, characterId);
    assert.equal(blockState.eventName, "三点菜单测试角色");
    const blockScreenshot = await captureScreenshot(
      cdp,
      "character-block-page-390x844.png",
    );

    await cdp.evaluate(`window.__characterActionsReloadMarker = true`);
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `!window.__characterActionsReloadMarker &&
        document.documentElement.dataset.pocketLabReady === "true" &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
      "reload",
      30000,
    );
    await unlockApp(cdp);
    await openCharacterChat(cdp, characterId);
    await cdp.evaluate(`
      (() => {
        document.getElementById("character-actions-button").click();
        document.getElementById("open-character-block-page").click();
      })()
    `);
    await waitForValue(
      cdp,
      `!document.getElementById("character-block-page").classList.contains("is-hidden")`,
      "block page after reload",
    );
    const persistedPage = await cdp.evaluate(`
      (() => ({
        name: document.getElementById("character-block-name").textContent.trim(),
        action: document.getElementById("confirm-character-block-label").textContent.trim(),
        noticeHidden:
          document.getElementById("chat-block-notice").classList.contains("is-hidden")
      }))()
    `);
    assert.equal(persistedPage.name, "三点菜单测试角色");
    assert.equal(persistedPage.action, "解除拉黑");
    assert.equal(persistedPage.noticeHidden, false);

    await cdp.evaluate(
      `document.getElementById("confirm-character-block").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("confirm-character-block-label").textContent.trim() ===
        "拉黑这个角色"`,
      "character unblock",
    );
    const unblocked = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getCharacter("${characterId}");
        return record?.isBlocked === false;
      })()
    `);
    assert.equal(unblocked, true);

    await cdp.evaluate(
      `document.getElementById("character-block-back").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("character-block-page").classList.contains("is-hidden")`,
      "block page close",
    );

    const keyboardMenu = await cdp.evaluate(`
      (() => {
        const button = document.getElementById("character-actions-button");
        button.focus();
        button.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "ArrowDown",
            bubbles: true,
            cancelable: true
          })
        );
        return new Promise((resolve) => {
          setTimeout(() => {
            const firstItem = document.getElementById("open-character-editor-page");
            const opened = !document.getElementById("character-actions-menu").hidden;
            const firstFocused = document.activeElement === firstItem;
            firstItem.dispatchEvent(
              new KeyboardEvent("keydown", {
                key: "Escape",
                bubbles: true,
                cancelable: true
              })
            );
            resolve({
              opened,
              firstFocused,
              closed: document.getElementById("character-actions-menu").hidden,
              focusRestored: document.activeElement === button
            });
          }, 30);
        });
      })()
    `);
    assert.deepEqual(keyboardMenu, {
      opened: true,
      firstFocused: true,
      closed: true,
      focusRestored: true,
    });

    for (const [width, height, mobile, screenshotName] of [
      [1280, 900, false, "character-actions-menu-1280x900.png"],
      [390, 844, true, ""],
      [320, 568, true, "character-actions-menu-320x568.png"],
    ]) {
      await setViewport(cdp, width, height, mobile);
      const layout = await cdp.evaluate(`
        (() => {
          const button = document.getElementById("character-actions-button");
          if (
            !document.getElementById("character-block-page").classList.contains("is-hidden")
          ) {
            document.getElementById("character-block-back").click();
          }
          if (document.getElementById("character-actions-menu").hidden) {
            button.click();
          }
          const menu = document.getElementById("character-actions-menu");
          const rect = menu.getBoundingClientRect();
          return {
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            menuLeft: rect.left,
            menuRight: rect.right,
            menuTop: rect.top,
            menuBottom: rect.bottom,
            withinViewport:
              rect.left >= -1 &&
              rect.right <= window.innerWidth + 1 &&
              rect.top >= 0 &&
              rect.bottom <= window.innerHeight + 1
          };
        })()
      `);
      assert.equal(layout.viewportWidth, width);
      assert.ok(layout.documentWidth <= width + 1);
      assert.equal(layout.withinViewport, true);
      if (screenshotName) {
        await captureScreenshot(cdp, screenshotName);
      }
    }

    await setViewport(cdp, 390, 844);
    await cdp.evaluate(`
      (() => {
        if (!document.getElementById("character-actions-menu").hidden) {
          document.getElementById("character-actions-button").click();
        }
        document.getElementById("chat-back").click();
      })()
    `);
    await waitForValue(
      cdp,
      `(() => {
        const listView = document.getElementById("character-list-view");
        const transform = getComputedStyle(listView).transform;
        return listView.classList.contains("is-active") &&
          !listView.classList.contains("is-app-opening") &&
          (transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)");
      })()`,
      "character list return",
    );
    await cdp.evaluate(`
      (() => {
        document.getElementById("add-character-from-list").click();
        document.getElementById("create-character-from-menu").click();
      })()
    `);
    await waitForValue(
      cdp,
      `!document.getElementById("character-modal").classList.contains("is-hidden")`,
      "new character overlay",
    );
    const newCharacterOverlay = await cdp.evaluate(`
      (() => ({
        title: document.getElementById("character-modal-title").textContent.trim(),
        pagePresentation:
          document.getElementById("character-modal").classList.contains("character-editor-page"),
        menuHidden: document.getElementById("character-add-menu").classList.contains("is-hidden")
      }))()
    `);
    assert.deepEqual(newCharacterOverlay, {
      title: "添加新角色",
      pagePresentation: false,
      menuHidden: true,
    });
    await cdp.evaluate(
      `document.getElementById("close-character-modal").click()`,
    );

    if (cdp.errors.length) {
      throw new Error(`Browser errors: ${cdp.errors.join(" | ")}`);
    }

    console.log(
      `Chat character actions browser tests passed. Screenshots: ${menuScreenshot}, ${editorScreenshot}, ${blockScreenshot}`,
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
