"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(ROOT, "work", "chat-color-browser");
const TEST_COLORS = Object.freeze({
  selfBackground: "#123456",
  selfText: "#f0e1d2",
  characterBackground: "#abcdef",
  characterText: "#102938",
});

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
      if (requestUrl.pathname === "/api/health") {
        const body = Buffer.from(
          JSON.stringify({
            ok: true,
            build: "chat-color-browser-test",
            checks: [],
          }),
        );
        response.writeHead(200, {
          "Cache-Control": "no-store",
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(body.length),
        });
        response.end(body);
        return;
      }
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
  throw new Error(`等待文件超时：${filePath}`);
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
              `CDP ${entry.method} 失败：${
                message.error.message || "未知错误"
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
          "浏览器发生未捕获异常";
        errors.push(`Runtime exception: ${description}`);
      }
      if (
        message.method === "Log.entryAdded" &&
        message.params?.entry?.level === "error"
      ) {
        const entry = message.params.entry;
        errors.push(
          `${entry.text || "浏览器错误"}${
            entry.url ? ` (${entry.url})` : ""
          }`,
        );
      }
    });

    socket.addEventListener("close", () => {
      failPending(new Error("Chrome DevTools WebSocket 已关闭。"));
    });

    socket.addEventListener("error", () => {
      failPending(new Error("Chrome DevTools WebSocket 连接失败。"));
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
              "JavaScript 执行失败",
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

    setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("连接 Chrome DevTools 超时。"));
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
    `等待“${label}”超时${lastError ? `：${lastError.message}` : "。"}`,
  );
}

async function setBrowserViewport(cdp, width, height, mobile) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  });
  await sleep(220);
}

async function captureScreenshot(cdp, fileName) {
  const result = await cdp.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  const filePath = path.join(ARTIFACT_DIR, fileName);
  fs.writeFileSync(filePath, Buffer.from(result.data, "base64"));
  return filePath;
}

function buildInjectedScript() {
  return `
(() => {
  localStorage.setItem("pocket-lab-api-url", "https://placeholder.example/v1");
  localStorage.setItem("pocket-lab-api-key", "placeholder-api-key");
  localStorage.setItem("pocket-lab-model-name", "placeholder-model");
  localStorage.setItem("pocket-lab-connected", "true");
  localStorage.setItem("pocket-lab-active-character-id", "color-role-a");
  localStorage.setItem("pocket-lab-lock-password-enabled", "false");
})();
`;
}

async function waitForApp(cdp, label) {
  await waitForValue(
    cdp,
    `Boolean(
      window.PocketLabStorage &&
      window.PocketLabBeautify &&
      window.PocketLabHomeScreenApp &&
      document.getElementById("bootstrap-status")?.classList.contains("is-hidden")
    )`,
    label,
    30000,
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
    "锁屏解锁",
  );
}

async function openChatColorSettings(cdp) {
  await cdp.evaluate(`document.getElementById("open-settings-app").click()`);
  await waitForValue(
    cdp,
    `document.getElementById("settings-view").classList.contains("is-active")`,
    "打开设置",
  );
  await cdp.evaluate(
    `document.getElementById("settings-beautify-section").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("beautify-view").classList.contains("is-active")`,
    "打开美化设置",
  );
  await cdp.evaluate(
    `document.querySelector('[data-beautify-main="chat-style"]').click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("beautify-view").dataset.beautifyCurrentPage === "chat-style" &&
      document.querySelector('[data-beautify-page="chat-style"]').hidden === false`,
    "打开聊天外观",
  );
}

async function openSeededChat(cdp) {
  await cdp.evaluate(
    `document.getElementById("beautify-back").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("beautify-view").dataset.beautifyCurrentPage === "menu"`,
    "返回美化菜单",
  );
  await cdp.evaluate(
    `document.getElementById("beautify-back").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("settings-view").classList.contains("is-active")`,
    "返回设置",
  );
  await cdp.evaluate(`document.getElementById("settings-back").click()`);
  await waitForValue(
    cdp,
    `document.getElementById("home-view").classList.contains("is-active")`,
    "返回主屏幕",
  );
  await cdp.evaluate(`document.getElementById("open-chat-app").click()`);
  await waitForValue(
    cdp,
    `document.getElementById("character-list-view").classList.contains("is-active") &&
      Boolean(document.querySelector(
        '#character-list [data-character-id="color-role-a"]'
      ))`,
    "打开带测试角色的对话列表",
  );
  await cdp.evaluate(`
    document.querySelector(
      '#character-list [data-character-id="color-role-a"]'
    ).click()
  `);
  await waitForValue(
    cdp,
    `document.getElementById("chat-view").classList.contains("is-active") &&
      Boolean(document.querySelector(
        "#chat-message-list-online .message-row-user .user-bubble"
      ))`,
    "打开测试角色聊天",
  );
}

async function run() {
  const staticServer = createStaticServer();
  const serverPort = await listen(staticServer);
  const profileDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "pocketlab-chat-color-"),
  );
  let chromeProcess = null;
  let cdp = null;

  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

  try {
    if (!fs.existsSync(CHROME_PATH)) {
      throw new Error(`找不到 Chrome：${CHROME_PATH}`);
    }

    chromeProcess = spawn(
      CHROME_PATH,
      [
        "--headless=new",
        "--disable-gpu",
        "--disable-software-rasterizer",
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
      throw new Error("Chrome 没有写出 DevTools 端口。");
    }

    let page = null;
    const pageDeadline = Date.now() + 15000;
    while (!page && Date.now() < pageDeadline) {
      try {
        const pages = await fetchJson(
          `http://127.0.0.1:${devtoolsPort}/json/list`,
        );
        page = pages.find(
          (entry) =>
            entry.type === "page" && entry.webSocketDebuggerUrl,
        );
      } catch {
        await sleep(100);
      }
    }
    if (!page) {
      throw new Error("Chrome 页面没有启动。");
    }

    cdp = await createCdpClient(page.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: buildInjectedScript(),
    });

    const url = `http://127.0.0.1:${serverPort}/`;
    await cdp.send("Page.navigate", { url });
    await waitForApp(cdp, "小手机初始化");
    await unlockPhone(cdp);

    const seedResult = await cdp.evaluate(`
      (async () => {
        await window.PocketLabStorage.open();
        await window.PocketLabStorage.saveCharacter({
          id: "color-role-a",
          name: "色盘测试角色",
          persona: "用于验证聊天气泡颜色设置。",
          avatarId: "",
          chatBackgroundImageId: "",
          worldBookId: "",
          selfProfileId: "",
          maxConsecutiveMessages: 3,
          isBlocked: false
        });
        await window.PocketLabStorage.saveMessagesForCharacter(
          "color-role-a",
          [
            {
              id: "color-user-online",
              characterId: "color-role-a",
              role: "user",
              content: "这是我的线上消息。",
              chatMode: "online",
              createdAt: Date.now() - 4000,
              failed: false,
              retracted: false
            },
            {
              id: "color-assistant-online",
              characterId: "color-role-a",
              role: "assistant",
              content: "这是角色在线上的回复。",
              speech: "这是角色在线上的回复。",
              emotion: "",
              thought: "",
              chatMode: "online",
              createdAt: Date.now() - 3000,
              failed: false,
              retracted: false
            },
            {
              id: "color-user-offline",
              characterId: "color-role-a",
              role: "user",
              content: "夜色里，我轻声说：“晚上好。”",
              chatMode: "offline",
              createdAt: Date.now() - 2000,
              failed: false,
              retracted: false
            },
            {
              id: "color-assistant-offline",
              characterId: "color-role-a",
              role: "assistant",
              content: "风吹过窗边，她抬眼看向你。\\n“你终于来了。”",
              speech: "风吹过窗边，她抬眼看向你。\\n“你终于来了。”",
              emotion: "",
              thought: "",
              chatMode: "offline",
              createdAt: Date.now() - 1000,
              failed: false,
              retracted: false
            }
          ]
        );
        localStorage.setItem("pocket-lab-active-character-id", "color-role-a");
        return true;
      })()
    `);
    assert.equal(seedResult, true, "测试角色和消息没有写入 IndexedDB。");

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForApp(cdp, "刷新后重新初始化");
    await unlockPhone(cdp);
    await openChatColorSettings(cdp);

    const initialSettings = await cdp.evaluate(`
      (() => {
        const inputs = [...document.querySelectorAll(
          '[data-beautify-page="chat-style"] .chat-color-input'
        )];
        return {
          count: inputs.length,
          values: inputs.map((input) => input.value),
          roundStyles: inputs.map((input) => {
            const style = getComputedStyle(input);
            const rect = input.getBoundingClientRect();
            return {
              type: input.type,
              width: rect.width,
              height: rect.height,
              borderRadius: style.borderRadius,
              appearance: style.appearance
            };
          })
        };
      })()
    `);
    assert.equal(initialSettings.count, 4, "聊天外观应有四个颜色控件。");
    assert.deepEqual(initialSettings.values, [
      "#d6f1fc",
      "#244e63",
      "#fffdf8",
      "#262d31",
    ]);
    initialSettings.roundStyles.forEach((style) => {
      assert.equal(style.type, "color");
      assert.equal(style.width, 43);
      assert.equal(style.height, 43);
      assert.equal(style.borderRadius, "50%");
      assert.equal(style.appearance, "none");
    });

    const movedFontLayout = await cdp.evaluate(`
      (() => {
        const phonePage = document.querySelector('[data-beautify-page="phone"]');
        const chatPage = document.querySelector('[data-beautify-page="chat-style"]');
        const ranges = [
          ...chatPage.querySelectorAll(".font-range")
        ];
        const globalRange = document.getElementById("beautify-global-size");
        const chatRange = document.getElementById("beautify-chat-size");
        return {
          phoneRangeCount: phonePage.querySelectorAll(".font-range").length,
          phoneTabCount: phonePage.querySelectorAll(".beautify-phone-tabs").length,
          phonePanelCount: phonePage.querySelectorAll(
            "[data-beautify-phone-panel]"
          ).length,
          chatRangeIds: ranges.map((range) => range.id),
          hasGlobalPreview: Boolean(
            chatPage.querySelector("#beautify-global-preview")
          ),
          hasChatPreview: Boolean(
            chatPage.querySelector("#beautify-chat-preview")
          ),
          globalMin: globalRange.min,
          globalMax: globalRange.max,
          chatMin: chatRange.min,
          chatMax: chatRange.max
        };
      })()
    `);
    assert.equal(movedFontLayout.phoneRangeCount, 0);
    assert.equal(movedFontLayout.phoneTabCount, 0);
    assert.equal(movedFontLayout.phonePanelCount, 0);
    assert.deepEqual(movedFontLayout.chatRangeIds, [
      "beautify-global-size",
      "beautify-chat-size",
    ]);
    assert.equal(movedFontLayout.hasGlobalPreview, true);
    assert.equal(movedFontLayout.hasChatPreview, true);
    assert.deepEqual(
      [
        movedFontLayout.globalMin,
        movedFontLayout.globalMax,
        movedFontLayout.chatMin,
        movedFontLayout.chatMax,
      ],
      ["12", "20", "11", "24"],
    );

    const movedFontSave = await cdp.evaluate(`
      (async () => {
        const globalRange = document.getElementById("beautify-global-size");
        const chatRange = document.getElementById("beautify-chat-size");
        globalRange.value = "18";
        globalRange.dispatchEvent(new Event("input", { bubbles: true }));
        chatRange.value = "22";
        chatRange.dispatchEvent(new Event("input", { bubbles: true }));
        await window.PocketLabBeautify.flush();
        const saved = await window.PocketLabAppearance.load();
        const rootStyle = getComputedStyle(document.documentElement);
        return {
          globalValue: globalRange.value,
          chatValue: chatRange.value,
          globalOutput: document.getElementById(
            "beautify-global-size-value"
          ).textContent,
          chatOutput: document.getElementById(
            "beautify-chat-size-value"
          ).textContent,
          globalPreviewSize: getComputedStyle(
            document.getElementById("beautify-global-preview")
          ).fontSize,
          chatPreviewSize: getComputedStyle(
            document.getElementById("beautify-chat-preview")
          ).fontSize,
          rootGlobalSize: rootStyle
            .getPropertyValue("--global-font-size")
            .trim(),
          rootChatSize: rootStyle
            .getPropertyValue("--chat-bubble-font-size")
            .trim(),
          savedGlobalSize: saved.globalFontSize,
          savedChatSize: saved.chatBubbleFontSize
        };
      })()
    `);
    assert.deepEqual(movedFontSave, {
      globalValue: "18",
      chatValue: "22",
      globalOutput: "18px",
      chatOutput: "22px",
      globalPreviewSize: "18px",
      chatPreviewSize: "22px",
      rootGlobalSize: "18px",
      rootChatSize: "22px",
      savedGlobalSize: 18,
      savedChatSize: 22,
    });

    const saveResult = await cdp.evaluate(`
      (async () => {
        const colors = ${JSON.stringify(TEST_COLORS)};
        const fields = {
          selfBackground: "beautify-self-background",
          selfText: "beautify-self-text",
          characterBackground: "beautify-character-background",
          characterText: "beautify-character-text"
        };
        for (const [key, id] of Object.entries(fields)) {
          const input = document.getElementById(id);
          input.value = colors[key];
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        await window.PocketLabBeautify.flush();
        return true;
      })()
    `);
    assert.equal(saveResult, true);

    await setBrowserViewport(cdp, 430, 932, true);
    const mobileSettings = await cdp.evaluate(`
      (() => {
        const page = document.querySelector('[data-beautify-page="chat-style"]');
        const characterPreview = page.querySelector(
          ".chat-color-preview-bubble.is-character"
        );
        const selfPreview = page.querySelector(
          ".chat-color-preview-bubble.is-self"
        );
        const characterStyle = getComputedStyle(characterPreview);
        const selfStyle = getComputedStyle(selfPreview);
        return {
          viewportWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          inputValues: [...page.querySelectorAll(".chat-color-input")].map(
            (input) => input.value
          ),
          outputValues: [...page.querySelectorAll(".chat-color-value")].map(
            (output) => output.textContent.trim()
          ),
          rootVariables: {
            selfBackground: getComputedStyle(document.documentElement)
              .getPropertyValue("--chat-self-bubble-bg").trim(),
            selfText: getComputedStyle(document.documentElement)
              .getPropertyValue("--chat-self-text-color").trim(),
            characterBackground: getComputedStyle(document.documentElement)
              .getPropertyValue("--chat-character-bubble-bg").trim(),
            characterText: getComputedStyle(document.documentElement)
              .getPropertyValue("--chat-character-text-color").trim()
          },
          characterPreview: {
            background: characterStyle.backgroundColor,
            color: characterStyle.color
          },
          selfPreview: {
            background: selfStyle.backgroundColor,
            color: selfStyle.color
          },
          withinViewport: page.getBoundingClientRect().right <= window.innerWidth + 1
        };
      })()
    `);
    assert.equal(
      mobileSettings.documentWidth <= mobileSettings.viewportWidth + 1,
      true,
      "手机视口出现横向溢出。",
    );
    assert.deepEqual(mobileSettings.inputValues, Object.values(TEST_COLORS));
    assert.deepEqual(mobileSettings.outputValues, [
      "#123456",
      "#F0E1D2",
      "#ABCDEF",
      "#102938",
    ]);
    assert.deepEqual(mobileSettings.rootVariables, TEST_COLORS);
    assert.deepEqual(mobileSettings.selfPreview, {
      background: "rgb(18, 52, 86)",
      color: "rgb(240, 225, 210)",
    });
    assert.deepEqual(mobileSettings.characterPreview, {
      background: "rgb(171, 205, 239)",
      color: "rgb(16, 41, 56)",
    });
    assert.equal(mobileSettings.withinViewport, true);
    const mobileScreenshot = await captureScreenshot(
      cdp,
      "chat-colors-mobile.png",
    );

    await setBrowserViewport(cdp, 1280, 900, false);
    const desktopSettings = await cdp.evaluate(`
      (() => {
        const page = document.querySelector('[data-beautify-page="chat-style"]');
        const input = page.querySelector(".chat-color-input");
        const rect = input.getBoundingClientRect();
        return {
          viewportWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          inputVisible:
            rect.width > 0 &&
            rect.height > 0 &&
            rect.left >= 0 &&
            rect.right <= window.innerWidth,
          controls: page.querySelectorAll(".chat-color-input").length
        };
      })()
    `);
    assert.equal(
      desktopSettings.documentWidth <= desktopSettings.viewportWidth + 1,
      true,
      "桌面视口出现横向溢出。",
    );
    assert.equal(desktopSettings.inputVisible, true);
    assert.equal(desktopSettings.controls, 4);
    const desktopScreenshot = await captureScreenshot(
      cdp,
      "chat-colors-desktop.png",
    );

    await setBrowserViewport(cdp, 430, 932, true);
    await openSeededChat(cdp);
    await sleep(200);

    const onlineColors = await cdp.evaluate(`
      (() => {
        const page = document.getElementById("chat-online-page");
        const userBubble = page.querySelector(
          ".message-row-user .user-bubble"
        );
        const assistantBubble = page.querySelector(
          ".message-row-assistant .assistant-bubble"
        );
        const userStyle = getComputedStyle(userBubble);
        const assistantStyle = getComputedStyle(assistantBubble);
        return {
          user: {
            background: userStyle.backgroundColor,
            color: userStyle.color
          },
          assistant: {
            background: assistantStyle.backgroundColor,
            color: assistantStyle.color
          }
        };
      })()
    `);
    assert.deepEqual(onlineColors.user, {
      background: "rgb(18, 52, 86)",
      color: "rgb(240, 225, 210)",
    });
    assert.deepEqual(onlineColors.assistant, {
      background: "rgb(171, 205, 239)",
      color: "rgb(16, 41, 56)",
    });

    await cdp.evaluate(
      `document.querySelector("#chat-mode-switch [data-chat-mode]").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("chat-online-page").hidden === true &&
        document.getElementById("chat-offline-page").hidden === false`,
      "切换线下聊天",
    );
    const offlineColors = await cdp.evaluate(`
      (() => {
        const page = document.getElementById("chat-offline-page");
        const userBubble = page.querySelector(
          ".offline-message-row-user .user-bubble"
        );
        const assistantBubble = page.querySelector(
          ".message-row-assistant .assistant-bubble"
        );
        const dialogue = assistantBubble.querySelector(".offline-dialogue");
        return {
          user: {
            background: getComputedStyle(userBubble).backgroundColor,
            color: getComputedStyle(userBubble).color
          },
          assistant: {
            background: getComputedStyle(assistantBubble).backgroundColor,
            color: getComputedStyle(assistantBubble).color
          },
          dialogueColor: getComputedStyle(dialogue).color
        };
      })()
    `);
    assert.deepEqual(offlineColors.user, onlineColors.user);
    assert.deepEqual(offlineColors.assistant, onlineColors.assistant);
    assert.equal(offlineColors.dialogueColor, "rgb(16, 41, 56)");

    const smsIsolation = await cdp.evaluate(`
      (() => {
        const message = document.createElement("div");
        message.className = "sms-message is-user";
        message.innerHTML = '<div class="sms-message-bubble"><p>短信保持原色</p></div>';
        document.body.appendChild(message);
        const bubble = message.querySelector(".sms-message-bubble");
        const style = getComputedStyle(bubble);
        const result = {
          background: style.backgroundColor,
          color: style.color
        };
        message.remove();
        return result;
      })()
    `);
    assert.notEqual(smsIsolation.background, "rgb(18, 52, 86)");
    assert.notEqual(smsIsolation.color, "rgb(240, 225, 210)");

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForApp(cdp, "颜色持久化刷新");
    await unlockPhone(cdp);
    await openChatColorSettings(cdp);
    const persisted = await cdp.evaluate(`
      (async () => {
        const page = document.querySelector(
          '[data-beautify-page="chat-style"]'
        );
        const saved = await window.PocketLabAppearance.load();
        return {
          inputValues: [...page.querySelectorAll(".chat-color-input")].map(
            (input) => input.value
          ),
          saved
        };
      })()
    `);
    assert.deepEqual(persisted.inputValues, Object.values(TEST_COLORS));
    assert.deepEqual(persisted.saved.chatColors, TEST_COLORS);
    assert.equal(persisted.saved.globalFontSize, 18);
    assert.equal(persisted.saved.chatBubbleFontSize, 22);

    if (cdp.errors.length) {
      throw new Error(`浏览器出现错误：${cdp.errors.join(" | ")}`);
    }

    console.log(
      [
        "Chat appearance browser regression passed: relocated font controls,",
        "font preview and persistence, four round palettes, live preview,",
        "online/offline bubbles, SMS isolation, and responsive layout.",
        `Mobile screenshot: ${mobileScreenshot}`,
        `Desktop screenshot: ${desktopScreenshot}`,
      ].join(" "),
    );
  } finally {
    try {
      cdp?.close();
    } catch {
      // Best-effort cleanup only.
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
