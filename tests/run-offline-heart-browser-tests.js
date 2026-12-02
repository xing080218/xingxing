"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OFFLINE_NARRATIVE =
  "夜雨落在旧木地板上，她把窗缝推开一条细线。\n“你终于来了。”她轻声说完，又把温热的茶推到你面前。";
const OFFLINE_FAILURE_NARRATIVE =
  "风铃在屋檐下响了一次又一次。\n她背对着门站了很久，最终还是没有把那句挽留说出口。";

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
      if (request.method === "HEAD") {
        response.end();
      } else {
        response.end(body);
      }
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
    await sleep(80);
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
              `CDP ${entry.method} 失败：${message.error.message || "未知错误"}`,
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
      const send = (method, params = {}) =>
        new Promise((resolveCommand, rejectCommand) => {
          const id = ++nextId;
          pending.set(id, {
            method,
            resolve: resolveCommand,
            reject: rejectCommand,
          });
          socket.send(
            JSON.stringify({
              id,
              method,
              params,
            }),
          );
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

    setTimeout(() => reject(new Error("连接 Chrome DevTools 超时。")), 15000);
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
    await sleep(120);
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
  await sleep(180);
}

function buildInjectedMockScript() {
  return `
(() => {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  const offlineNarrative = ${JSON.stringify(OFFLINE_NARRATIVE)};
  const offlineFailureNarrative = ${JSON.stringify(
    OFFLINE_FAILURE_NARRATIVE,
  )};

  localStorage.setItem("pocket-lab-api-url", "https://placeholder.example/v1");
  localStorage.setItem("pocket-lab-api-key", "placeholder-api-key");
  localStorage.setItem("pocket-lab-model-name", "placeholder-model");
  localStorage.setItem("pocket-lab-connected", "true");
  localStorage.setItem("pocket-lab-active-character-id", "offline-role-a");
  localStorage.setItem("pocket-lab-lock-password-enabled", "false");
  sessionStorage.removeItem("pocket-lab-api-key");
  sessionStorage.removeItem("pocket-lab-connected");

  const testState = {
    chatRequests: [],
    failNextHeart: false,
    heartCount: 0,
    heartRequests: []
  };
  window.__offlineHeartTest = testState;

  const jsonResponse = (payload, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });

  const sseResponse = (frames) => {
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        for (const frame of frames) {
          controller.enqueue(encoder.encode(frame));
          await new Promise((resolve) => setTimeout(resolve, 8));
        }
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
  };

  globalThis.fetch = async (input, init = {}) => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input && typeof input.url === "string"
          ? input.url
          : "";
    const url = new URL(rawUrl, location.href);
    const requestBody =
      typeof init.body === "string" && init.body
        ? JSON.parse(init.body)
        : {};

    if (url.pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        build: "offline-heart-browser-test",
        checks: []
      });
    }

    if (url.pathname === "/api/chat-stream") {
      testState.chatRequests.push({
        chatMode: requestBody.chatMode || "",
        roleId: requestBody.roleId || "",
        messageCount: Array.isArray(requestBody.messages)
          ? requestBody.messages.length
          : 0
      });
      if (requestBody.chatMode === "offline") {
        const narrative = testState.failNextHeart
          ? offlineFailureNarrative
          : offlineNarrative;
        return sseResponse([
          'data: {"type":"delta","text":' +
            JSON.stringify(narrative) +
            "}\\n\\n",
          'data: {"type":"done"}\\n\\n'
        ]);
      }
      return sseResponse([
        'data: {"type":"delta","text":"<emo"}\\n\\n',
        'data: {"type":"delta","text":"tion>安心</emotion><spee"}\\n\\n',
        'data: {"type":"delta","text":"ch>我在。\\\\n今天也会陪着你。</speech><thought>她不想让你担心。</thought>"}\\n\\n',
        'data: {"type":"done"}\\n\\n'
      ]);
    }

    if (url.pathname === "/api/offline-heart") {
      testState.heartCount += 1;
      testState.heartRequests.push({
        characterName: requestBody.characterName || "",
        hasLatestHeartThought: Boolean(requestBody.latestHeartThought),
        hasMemoryContext: Boolean(requestBody.memoryContext),
        hasWorldBook: Boolean(requestBody.worldBook),
        messageCount: Array.isArray(requestBody.messages)
          ? requestBody.messages.length
          : 0,
        messageId: requestBody.messageId || "",
        narrative: requestBody.narrative || "",
        roleId: requestBody.roleId || "",
        userProfileName: requestBody.userProfile?.name || ""
      });
      if (testState.failNextHeart) {
        testState.failNextHeart = false;
        return jsonResponse({
          ok: false,
          error: {
            title: "测试用线下心声失败",
            message: "模拟模型暂时没有返回心声。",
            nextStep: "保留线下剧情，稍后重试心声。"
          }
        });
      }
      return jsonResponse({
        ok: true,
        data: {
          emotion: "紧张",
          thought: "她担心你会离开，所以把真正想说的话藏在了雨声里。"
        }
      });
    }

    if (url.pathname === "/api/test") {
      return jsonResponse({
        ok: true,
        reply: "占位测试通过",
        status: 200,
        model: "placeholder-model",
        latencyMs: 1,
        endpoint: "chat/completions"
      });
    }

    return nativeFetch(input, init);
  };
})();
`;
}

async function run() {
  const staticServer = createStaticServer();
  const serverPort = await listen(staticServer);
  const profileDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "pocketlab-offline-heart-"),
  );
  let chromeProcess = null;
  let cdp = null;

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
      source: buildInjectedMockScript(),
    });

    const url = `http://127.0.0.1:${serverPort}/`;
    await cdp.send("Page.navigate", { url });
    await waitForValue(
      cdp,
      `Boolean(
        window.PocketLabStorage &&
        window.PocketLabOfflineHeartClient &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")
      )`,
      "小手机初始化",
      30000,
    );

    const seedResult = await cdp.evaluate(`
      (async () => {
        await window.PocketLabStorage.open();
        await window.PocketLabStorage.saveCharacter({
          id: "offline-role-a",
          name: "线下角色甲",
          persona: "你是线下角色甲，温柔、谨慎，习惯把关心藏进细节里。",
          avatarId: "",
          chatBackgroundImageId: "",
          worldBookId: "",
          selfProfileId: "",
          maxConsecutiveMessages: 3,
          isBlocked: false
        });
        await window.PocketLabStorage.saveCharacter({
          id: "offline-role-b",
          name: "线下角色乙",
          persona: "你是线下角色乙，安静、坦率，喜欢在窗边看书。",
          avatarId: "",
          chatBackgroundImageId: "",
          worldBookId: "",
          selfProfileId: "",
          maxConsecutiveMessages: 3,
          isBlocked: false
        });
        await window.PocketLabStorage.saveMessagesForCharacter(
          "offline-role-a",
          []
        );
        await window.PocketLabStorage.saveMessagesForCharacter(
          "offline-role-b",
          [{
            id: "seed-role-b-assistant",
            characterId: "offline-role-b",
            role: "assistant",
            content: "她在窗边安静地翻过一页书。",
            speech: "她在窗边安静地翻过一页书。",
            emotion: "安静",
            thought: "这是角色乙自己的心声，不应该出现在角色甲页面。",
            chatMode: "offline",
            turnId: "turn-role-b-seed",
            createdAt: Date.now() - 1000,
            failed: false,
            retracted: false,
            retractedMode: ""
          }]
        );
        localStorage.setItem(
          "pocket-lab-active-character-id",
          "offline-role-a"
        );
        return true;
      })()
    `);
    assert.equal(seedResult, true, "测试角色没有写入 IndexedDB。");

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `Boolean(
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden") &&
        window.PocketLabHomeScreenApp
      )`,
      "刷新后重新初始化",
      30000,
    );
    await cdp.evaluate(
      `document.getElementById("lock-screen").dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          bubbles: true,
          cancelable: true
        })
      )`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("lock-screen").classList.contains("is-unlocked")`,
      "锁屏解锁",
    );

    await cdp.evaluate(
      `document.getElementById("open-chat-app").click()`,
    );
    await waitForValue(
      cdp,
      `Boolean(document.querySelector(
        '#character-list [data-character-id="offline-role-a"]'
      ))`,
      "角色列表出现测试角色",
    );
    await cdp.evaluate(
      `document.querySelector(
        '#character-list [data-character-id="offline-role-a"]'
      ).click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("chat-view").classList.contains("is-active")`,
      "打开角色甲聊天",
    );
    for (const [width, height, mobile] of [
      [1280, 900, false],
      [390, 844, true],
      [320, 568, true],
    ]) {
      await setBrowserViewport(cdp, width, height, mobile);
      const headerModeLayout = await cdp.evaluate(`
        (() => {
          const control = document.getElementById("chat-mode-switch");
          const menuButton = document.getElementById("character-actions-button");
          const header = document.querySelector(".chat-header");
          const controlRect = control.getBoundingClientRect();
          const menuButtonRect = menuButton.getBoundingClientRect();
          const headerRect = header.getBoundingClientRect();
          return {
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            parentIsHeaderActions:
              control.parentElement.classList.contains("chat-header-actions"),
            outsideComposer: !document.getElementById("chat-form").contains(control),
            beforeMenuButton:
              controlRect.right <= menuButtonRect.left + 1 &&
              menuButtonRect.left - controlRect.right <= 8,
            sameRow:
              Math.abs(
                (controlRect.top + controlRect.bottom) / 2 -
                  (menuButtonRect.top + menuButtonRect.bottom) / 2
              ) <= 2,
            withinHeader:
              controlRect.left >= headerRect.left - 1 &&
              controlRect.right <= headerRect.right + 1 &&
              controlRect.top >= headerRect.top - 1 &&
              controlRect.bottom <= headerRect.bottom + 1,
            touchTargets:
              [...control.querySelectorAll("button")].every(
                (button) => button.getBoundingClientRect().height >= 32
              ),
            labelsFit: control.scrollWidth <= control.clientWidth + 1,
            modeButtonCount:
              control.querySelectorAll("[data-chat-mode]").length,
            mode: control.querySelector("[data-chat-mode]")?.dataset.chatMode || "",
            modeText:
              control.querySelector("[data-chat-mode]")?.textContent.trim() || ""
          };
        })()
      `);
      assert.equal(headerModeLayout.viewportWidth, width);
      assert.ok(headerModeLayout.documentWidth <= width + 1);
      assert.equal(headerModeLayout.parentIsHeaderActions, true);
      assert.equal(headerModeLayout.outsideComposer, true);
      assert.equal(headerModeLayout.beforeMenuButton, true);
      assert.equal(headerModeLayout.sameRow, true);
      assert.equal(headerModeLayout.withinHeader, true);
      assert.equal(headerModeLayout.touchTargets, true);
      assert.equal(headerModeLayout.labelsFit, true);
      assert.equal(headerModeLayout.modeButtonCount, 1);
      assert.equal(headerModeLayout.mode, "online");
      assert.equal(headerModeLayout.modeText, "线上聊天");
    }
    await setBrowserViewport(cdp, 390, 844, true);
    await cdp.evaluate(
      `document.querySelector("#chat-mode-switch [data-chat-mode]").click()`,
    );
    await waitForValue(
      cdp,
      `(() => {
        const button = document.querySelector("#chat-mode-switch [data-chat-mode]");
        return button.dataset.chatMode === "offline" &&
          button.textContent.trim() === "线下聊天" &&
          button.getAttribute("aria-pressed") === "true";
      })()`,
      "切换到线下聊天",
    );

    await cdp.evaluate(`
      (() => {
        const input = document.getElementById("chat-input");
        input.value = "雨下得很大，我带了热茶来。";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("send-chat").click();
        return true;
      })()
    `);
    await waitForValue(
      cdp,
      `!document.getElementById("reply-pending-batch").disabled`,
      "待总结消息进入可回复状态",
    );
    await cdp.evaluate(
      `document.getElementById("reply-pending-batch").click()`,
    );
    await waitForValue(
      cdp,
      `Array.from(document.querySelectorAll(
        ".message-row-assistant.offline-message-row .offline-message-copy"
      )).some((node) => node.textContent.includes("夜雨落在旧木地板上"))`,
      "线下剧情显示",
      30000,
    );

    const offlineBubbleLayouts = {};
    for (const [width, height] of [
      [390, 844],
      [320, 568],
    ]) {
      await setBrowserViewport(cdp, width, height, true);
      offlineBubbleLayouts[width] = await cdp.evaluate(`
        (() => {
          const page = document.getElementById("chat-offline-page");
          const userRow = page.querySelector(".message-row-user");
          const assistantRow = page.querySelector(".message-row-assistant");
          const userBubble = userRow?.querySelector(".user-bubble");
          const assistantBubble = assistantRow?.querySelector(
            ".assistant-bubbles .assistant-bubble:last-child"
          );
          const composer = document.getElementById("chat-form");
          const input = document.getElementById("chat-input");
          const sendButton = document.getElementById("send-chat");
          const styleSnapshot = (node) => {
            const style = getComputedStyle(node);
            return {
              paddingTop: style.paddingTop,
              paddingRight: style.paddingRight,
              paddingBottom: style.paddingBottom,
              paddingLeft: style.paddingLeft,
              borderTopLeftRadius: style.borderTopLeftRadius,
              borderTopRightRadius: style.borderTopRightRadius,
              borderBottomLeftRadius: style.borderBottomLeftRadius,
              borderBottomRightRadius: style.borderBottomRightRadius,
              fontFamily: style.fontFamily,
              fontSize: style.fontSize,
              lineHeight: style.lineHeight,
              color: style.color,
              backgroundColor: style.backgroundColor,
              borderColor: style.borderColor
            };
          };
          const pageRect = page.getBoundingClientRect();
          const bubblesWithinPage = [userBubble, assistantBubble].every(
            (bubble) => {
              const rect = bubble.getBoundingClientRect();
              return rect.left >= pageRect.left - 1 &&
                rect.right <= pageRect.right + 1;
            }
          );
          window.__offlineComposerNode = composer;
          return {
            width: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            userRowClasses: userRow.className,
            assistantRowClasses: assistantRow.className,
            userBubbleClasses: userBubble.className,
            assistantBubbleClasses: assistantBubble.className,
            bubblesWithinPage,
            userBubbleStyle: styleSnapshot(userBubble),
            assistantBubbleStyle: styleSnapshot(assistantBubble),
            composerStyle: styleSnapshot(composer),
            inputStyle: styleSnapshot(input),
            sendButtonStyle: styleSnapshot(sendButton)
          };
        })()
      `);
      assert.equal(offlineBubbleLayouts[width].width, width);
      assert.ok(
        offlineBubbleLayouts[width].documentWidth <= width + 1,
        `线下聊天在 ${width}px 宽度出现横向溢出`,
      );
      assert.match(
        offlineBubbleLayouts[width].userRowClasses,
        /\bmessage-row-user\b/,
      );
      assert.match(
        offlineBubbleLayouts[width].assistantRowClasses,
        /\bmessage-row-assistant\b/,
      );
      assert.match(
        offlineBubbleLayouts[width].userBubbleClasses,
        /\buser-bubble\b/,
      );
      assert.match(
        offlineBubbleLayouts[width].assistantBubbleClasses,
        /\bassistant-bubble\b/,
      );
      assert.equal(offlineBubbleLayouts[width].bubblesWithinPage, true);
    }
    await setBrowserViewport(cdp, 390, 844, true);

    await waitForValue(
      cdp,
      `Boolean(
        window.__offlineHeartTest &&
        window.__offlineHeartTest.heartCount >= 1 &&
        !document.getElementById("chat-header-emotion-chip").hidden
      )`,
      "线下心声生成并显示情绪",
      30000,
    );

    const firstHeartUi = await cdp.evaluate(`
      (() => {
        const chip = document.getElementById("chat-header-emotion-chip");
        chip.click();
        const panel = document.getElementById("chat-header-thought-panel");
        return {
          emotion: chip.textContent.trim(),
          panelHidden: panel.hidden,
          thought: panel.textContent.trim()
        };
      })()
    `);
    assert.equal(firstHeartUi.emotion, "紧张");
    assert.equal(firstHeartUi.panelHidden, false);
    assert.match(firstHeartUi.thought, /担心你会离开/);

    const firstStoredMessage = await cdp.evaluate(`
      (async () => {
        const messages = await window.PocketLabStorage.getMessages(
          "offline-role-a"
        );
        const latestAssistant = [...messages]
          .reverse()
          .find((message) => message.role === "assistant");
        return {
          chatMode: latestAssistant?.chatMode || "",
          content: latestAssistant?.content || "",
          emotion: latestAssistant?.emotion || "",
          thought: latestAssistant?.thought || ""
        };
      })()
    `);
    assert.equal(firstStoredMessage.chatMode, "offline");
    assert.match(firstStoredMessage.content, /夜雨落在旧木地板上/);
    assert.equal(firstStoredMessage.emotion, "紧张");
    assert.match(firstStoredMessage.thought, /担心你会离开/);

    const firstHeartRequest = await cdp.evaluate(
      `window.__offlineHeartTest.heartRequests[0]`,
    );
    assert.equal(firstHeartRequest.roleId, "offline-role-a");
    assert.equal(firstHeartRequest.characterName, "线下角色甲");
    assert.equal(firstHeartRequest.narrative, OFFLINE_NARRATIVE);
    assert.ok(firstHeartRequest.messageCount >= 2);

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `Boolean(
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden") &&
        window.PocketLabOfflineHeartClient
      )`,
      "持久化检查刷新",
      30000,
    );
    await cdp.evaluate(
      `document.getElementById("lock-screen").dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          bubbles: true,
          cancelable: true
        })
      )`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("lock-screen").classList.contains("is-unlocked")`,
      "刷新后再次解锁",
    );
    await cdp.evaluate(
      `document.getElementById("open-chat-app").click()`,
    );
    await waitForValue(
      cdp,
      `Boolean(document.querySelector(
        '#character-list [data-character-id="offline-role-a"]'
      ))`,
      "刷新后角色列表恢复",
    );
    await cdp.evaluate(
      `document.querySelector(
        '#character-list [data-character-id="offline-role-a"]'
      ).click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("chat-online-page").hidden === false &&
        document.getElementById("chat-offline-page").hidden === true`,
      "Refresh defaults to the online chat page",
    );
    await cdp.evaluate(`
      (() => {
        document.querySelector("#chat-mode-switch [data-chat-mode]").click();
        return true;
      })()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("chat-online-page").hidden === true &&
        document.getElementById("chat-offline-page").hidden === false`,
      "Only the offline chat page is visible",
    );
    await waitForValue(
      cdp,
      `document.getElementById("chat-header-emotion-chip").textContent.trim() === "紧张"`,
      "刷新后情绪恢复",
    );
    const restoredHeart = await cdp.evaluate(`
      (() => {
        const chip = document.getElementById("chat-header-emotion-chip");
        chip.click();
        const panel = document.getElementById("chat-header-thought-panel");
        return {
          panelHidden: panel.hidden,
          narrativeVisible: Array.from(document.querySelectorAll(
            ".message-row-assistant.offline-message-row .offline-message-copy"
          )).some((node) => node.textContent.includes("夜雨落在旧木地板上")),
          thought: panel.textContent.trim()
        };
      })()
    `);
    assert.equal(restoredHeart.narrativeVisible, true);
    assert.equal(restoredHeart.panelHidden, false);
    assert.match(restoredHeart.thought, /担心你会离开/);
    await cdp.evaluate(
      `window.__offlineComposerNode = document.getElementById("chat-form")`,
    );

    await cdp.evaluate(`
      (() => {
        document.querySelector("#chat-mode-switch [data-chat-mode]").click();
        return true;
      })()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("chat-online-page").hidden === false &&
        document.getElementById("chat-offline-page").hidden === true`,
      "Switch back to the online chat page",
    );

    await cdp.evaluate(`
      (() => {
        window.__offlineHeartTest.failNextHeart = true;
        document.querySelector("#chat-mode-switch [data-chat-mode]").click();
        return true;
      })()
    `);
    await waitForValue(
      cdp,
      `(() => {
        const button = document.querySelector("#chat-mode-switch [data-chat-mode]");
        return button.dataset.chatMode === "offline" &&
          button.textContent.trim() === "线下聊天";
      })()`,
      "失败分支切换到线下",
    );
    await cdp.evaluate(`
      (() => {
        const input = document.getElementById("chat-input");
        input.value = "那我先走了，明天还会来。";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("send-chat").click();
        return true;
      })()
    `);
    await waitForValue(
      cdp,
      `!document.getElementById("reply-pending-batch").disabled`,
      "失败分支消息可回复",
    );
    await cdp.evaluate(
      `document.getElementById("reply-pending-batch").click()`,
    );
    await waitForValue(
      cdp,
      `Array.from(document.querySelectorAll(
        ".message-row-assistant.offline-message-row .offline-message-copy"
      )).some((node) => node.textContent.includes("风铃在屋檐下"))`,
      "心声失败时线下剧情仍显示",
      30000,
    );
    await waitForValue(
      cdp,
      `window.__offlineHeartTest.heartCount >= 1 &&
        window.__offlineHeartTest.failNextHeart === false`,
      "模拟线下心声失败完成",
      30000,
    );
    await sleep(300);
    const failureResult = await cdp.evaluate(`
      (async () => {
        const messages = await window.PocketLabStorage.getMessages(
          "offline-role-a"
        );
        const latestAssistant = [...messages]
          .reverse()
          .find((message) => message.role === "assistant");
        return {
          chipHidden: document.getElementById(
            "chat-header-emotion-chip"
          ).hidden,
          content: latestAssistant?.content || "",
          emotion: latestAssistant?.emotion || "",
          narrativeVisible: Array.from(document.querySelectorAll(
            ".message-row-assistant.offline-message-row .offline-message-copy"
          )).some((node) => node.textContent.includes("风铃在屋檐下"))
        };
      })()
    `);
    assert.equal(failureResult.narrativeVisible, true);
    assert.match(failureResult.content, /风铃在屋檐下/);
    assert.equal(failureResult.emotion, "");
    assert.equal(failureResult.chipHidden, true);

    await cdp.evaluate(`
      (() => {
        document.querySelector("#chat-mode-switch [data-chat-mode]").click();
        return true;
      })()
    `);
    await waitForValue(
      cdp,
      `(() => {
        const button = document.querySelector("#chat-mode-switch [data-chat-mode]");
        return button.dataset.chatMode === "online" &&
          button.textContent.trim() === "线上聊天";
      })()`,
      "切回线上聊天",
    );
    await cdp.evaluate(`
      (() => {
        const input = document.getElementById("chat-input");
        input.value = "线上也能收到吗？";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("send-chat").click();
        return true;
      })()
    `);
    await waitForValue(
      cdp,
      `!document.getElementById("reply-pending-batch").disabled`,
      "线上消息可回复",
    );
    await cdp.evaluate(
      `document.getElementById("reply-pending-batch").click()`,
    );
    await waitForValue(
      cdp,
      `Array.from(document.querySelectorAll(
        ".message-row-assistant:not(.offline-message-row) .assistant-bubble"
      )).some((node) => node.textContent.includes("今天也会陪着你"))`,
      "线上 XML 回复显示为聊天气泡",
      30000,
    );
    const onlineResult = await cdp.evaluate(`
      (async () => {
        const text = document.getElementById("chat-message-list-online").innerText;
        const messages = await window.PocketLabStorage.getMessages(
          "offline-role-a"
        );
        const latestAssistant = [...messages]
          .reverse()
          .find((message) => message.role === "assistant");
        return {
          bubbleText: latestAssistant?.speech || "",
          chatMode: latestAssistant?.chatMode || "",
          hasEmotionTag: text.includes("<emotion>"),
          hasSpeechTag: text.includes("<speech>"),
          hasThoughtTag: text.includes("<thought>")
        };
      })()
    `);
    assert.equal(onlineResult.chatMode, "online");
    assert.match(onlineResult.bubbleText, /今天也会陪着你/);
    assert.equal(onlineResult.hasEmotionTag, false);
    assert.equal(onlineResult.hasSpeechTag, false);
    assert.equal(onlineResult.hasThoughtTag, false);

    const onlineBubbleLayout = await cdp.evaluate(`
      (() => {
        const page = document.getElementById("chat-online-page");
        const userRow = page.querySelector(".message-row-user");
        const assistantRow = page.querySelector(".message-row-assistant");
        const userBubble = userRow?.querySelector(".user-bubble");
        const assistantBubble = assistantRow?.querySelector(
          ".assistant-bubbles .assistant-bubble:last-child"
        );
        const composer = document.getElementById("chat-form");
        const input = document.getElementById("chat-input");
        const sendButton = document.getElementById("send-chat");
        const styleSnapshot = (node) => {
          const style = getComputedStyle(node);
          return {
            paddingTop: style.paddingTop,
            paddingRight: style.paddingRight,
            paddingBottom: style.paddingBottom,
            paddingLeft: style.paddingLeft,
            borderTopLeftRadius: style.borderTopLeftRadius,
            borderTopRightRadius: style.borderTopRightRadius,
            borderBottomLeftRadius: style.borderBottomLeftRadius,
            borderBottomRightRadius: style.borderBottomRightRadius,
            fontFamily: style.fontFamily,
            fontSize: style.fontSize,
            lineHeight: style.lineHeight,
            color: style.color,
            backgroundColor: style.backgroundColor,
            borderColor: style.borderColor
          };
        };
        return {
          sameComposerNode: composer === window.__offlineComposerNode,
          userBubbleStyle: styleSnapshot(userBubble),
          assistantBubbleStyle: styleSnapshot(assistantBubble),
          composerStyle: styleSnapshot(composer),
          inputStyle: styleSnapshot(input),
          sendButtonStyle: styleSnapshot(sendButton)
        };
      })()
    `);
    assert.equal(onlineBubbleLayout.sameComposerNode, true);
    assert.deepEqual(
      offlineBubbleLayouts[390].userBubbleStyle,
      onlineBubbleLayout.userBubbleStyle,
    );
    assert.deepEqual(
      offlineBubbleLayouts[390].assistantBubbleStyle,
      onlineBubbleLayout.assistantBubbleStyle,
    );
    assert.deepEqual(
      offlineBubbleLayouts[390].composerStyle,
      onlineBubbleLayout.composerStyle,
    );
    assert.deepEqual(
      offlineBubbleLayouts[390].inputStyle,
      onlineBubbleLayout.inputStyle,
    );
    assert.deepEqual(
      offlineBubbleLayouts[390].sendButtonStyle,
      onlineBubbleLayout.sendButtonStyle,
    );

    await cdp.evaluate(`document.getElementById("chat-back").click()`);
    await waitForValue(
      cdp,
      `Boolean(document.querySelector(
        '#character-list [data-character-id="offline-role-b"]'
      ))`,
      "返回角色列表",
    );
    await cdp.evaluate(
      `document.querySelector(
        '#character-list [data-character-id="offline-role-b"]'
      ).click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("chat-online-page").hidden === false &&
        document.getElementById("chat-offline-page").hidden === true`,
      "Role B opens on the online chat page",
    );
    await cdp.evaluate(`
      (() => {
        document.querySelector("#chat-mode-switch [data-chat-mode]").click();
        return true;
      })()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("chat-online-page").hidden === true &&
        document.getElementById("chat-offline-page").hidden === false`,
      "Role B is shown on the offline chat page",
    );
    await waitForValue(
      cdp,
      `document.getElementById("chat-header-emotion-chip").textContent.trim() === "安静"`,
      "角色乙恢复自己的心声",
    );
    const roleIsolation = await cdp.evaluate(`
      (() => {
        const chip = document.getElementById("chat-header-emotion-chip");
        chip.click();
        const panel = document.getElementById("chat-header-thought-panel");
        return {
          emotion: chip.textContent.trim(),
          panelHidden: panel.hidden,
          thought: panel.textContent.trim()
        };
      })()
    `);
    assert.equal(roleIsolation.emotion, "安静");
    assert.equal(roleIsolation.panelHidden, false);
    assert.match(roleIsolation.thought, /角色乙自己的心声/);
    assert.doesNotMatch(roleIsolation.thought, /担心你会离开/);

    if (cdp.errors.length) {
      throw new Error(`浏览器出现错误：${cdp.errors.join(" | ")}`);
    }

    console.log(
      "Offline heart browser regression passed: generation, persistence, role isolation, failure fallback, and online chat.",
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
