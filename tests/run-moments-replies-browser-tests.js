"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(ROOT, "work", "moments-replies");
const MOMENT_ID = "browser-reply-moment";
const CHARACTER_ID = "browser-reply-character";
const FIRST_REPLY = "First saved reply";
const SECOND_REPLY = "Second saved reply";
const FIRST_CHARACTER_REPLY = "第一条角色回复";
const RETRY_CHARACTER_REPLY = "重试成功后的角色回复";
const GENERATED_CHARACTER_MOMENT = "Generated character Moment";
const CHARACTER_MOMENT_USER_REPLY = "My reply to the character Moment";
const CHARACTER_MOMENT_FAILED_USER_REPLY =
  "A reply that needs a character retry";
const CHARACTER_MOMENT_AUTHOR_REPLY =
  "The character replied to my comment";
const CHARACTER_MOMENT_RETRY_REPLY =
  "The character answered after retry";
const VISIBLE_AUDIENCE_CHARACTER_ID = "audience-visible-character";
const HIDDEN_AUDIENCE_CHARACTER_ID = "audience-hidden-character";
const AUDIENCE_MOMENT = "A Moment visible to one selected role";
const PRIVATE_AUDIENCE_MOMENT = "A Moment visible only to me";
const SELF_PROFILE_ID = "browser-self-profile";
const SELF_AVATAR_ID = "browser-self-avatar";
const SELF_AVATAR_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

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

function buildInjectedScript() {
  return `
(() => {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  localStorage.setItem("pocket-lab-api-url", "https://placeholder.example/v1");
  localStorage.setItem("pocket-lab-api-key", "placeholder-api-key");
  localStorage.setItem("pocket-lab-model-name", "placeholder-model");
  localStorage.setItem("pocket-lab-connected", "true");
  localStorage.setItem("pocket-lab-lock-password-enabled", "false");
  sessionStorage.removeItem("pocket-lab-api-key");
  sessionStorage.removeItem("pocket-lab-connected");
  globalThis.__momentsChatRequestCount = 0;
  globalThis.__momentsChatRequests = [];
  globalThis.__momentsChatShouldFail = false;

  globalThis.fetch = async (input, init = {}) => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input && typeof input.url === "string"
          ? input.url
          : "";
    const url = new URL(rawUrl, location.href);

    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({
        ok: true,
        build: "moments-replies-browser-test",
        checks: []
      }), {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }

    if (url.pathname === "/api/chat") {
      let requestBody = {};
      try {
        requestBody = JSON.parse(String(init.body || "{}"));
      } catch {
        requestBody = {};
      }
      globalThis.__momentsChatRequestCount += 1;
      globalThis.__momentsChatRequests.push(requestBody);
      await new Promise((resolve) => setTimeout(resolve, 450));

      if (globalThis.__momentsChatShouldFail) {
        return new Response(JSON.stringify({
          ok: false,
          error: {
            message: "模拟模型服务暂时不可用"
          }
        }), {
          status: 503,
          headers: { "Content-Type": "application/json; charset=utf-8" }
        });
      }

      const lastMessage =
        Array.isArray(requestBody.messages)
          ? requestBody.messages[requestBody.messages.length - 1]
          : null;
      const prompt =
        lastMessage && typeof lastMessage.content === "string"
          ? lastMessage.content
          : "";
      let content;
      if (prompt.includes("本人的朋友圈写一条新动态")) {
        content = ${JSON.stringify(GENERATED_CHARACTER_MOMENT)};
      } else if (
        prompt.includes(${JSON.stringify(CHARACTER_MOMENT_FAILED_USER_REPLY)})
      ) {
        content = ${JSON.stringify(CHARACTER_MOMENT_RETRY_REPLY)};
      } else if (
        prompt.includes(${JSON.stringify(CHARACTER_MOMENT_USER_REPLY)})
      ) {
        content = ${JSON.stringify(CHARACTER_MOMENT_AUTHOR_REPLY)};
      } else if (prompt.includes(${JSON.stringify(SECOND_REPLY)})) {
        content = ${JSON.stringify(RETRY_CHARACTER_REPLY)};
      } else {
        content =
          "<emotion>开心</emotion><speech>" +
          ${JSON.stringify(FIRST_CHARACTER_REPLY)} +
          "</speech><thought>这是隐藏心声</thought>";
      }
      return new Response(JSON.stringify({
        ok: true,
        content
      }), {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }

    return nativeFetch(input, init);
  };
})();
`;
}

async function setViewport(cdp, width, height, mobile) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
  await sleep(180);
}

async function unlockApp(cdp) {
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
    "lock screen unlock",
  );
}

async function openMoments(cdp) {
  await cdp.evaluate(
    `document.getElementById("open-chat-app").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("character-list-view").classList.contains("is-active")`,
    "conversation app",
  );
  await cdp.evaluate(
    `document.getElementById("conversation-moments-tab").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("conversation-moments-panel").getAttribute("aria-hidden") === "false"`,
    "Moments tab",
  );
  await waitForValue(
    cdp,
    `Boolean(document.querySelector(
      '[data-moment-id="${MOMENT_ID}"] [data-moment-reply-toggle]'
    ))`,
    "character comment",
  );
}

async function openReplyComposer(cdp) {
  await cdp.evaluate(
    `document.querySelector(
      '[data-moment-id="${MOMENT_ID}"] [data-moment-reply-toggle]'
    ).click()`,
  );
  await waitForValue(
    cdp,
    `Boolean(document.querySelector('[data-moment-reply-input]'))`,
    "reply composer",
  );
}

async function openPublishComposer(cdp, expectedCharacterCount = 4) {
  await cdp.evaluate(
    `document.getElementById("publish-moment").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("moments-composer-modal")
      .getAttribute("aria-hidden") === "false"`,
    "publish composer",
  );
  try {
    await waitForValue(
      cdp,
      `document.querySelectorAll(
        '#moments-audience-list input[type="checkbox"]'
      ).length === ${expectedCharacterCount}`,
      "audience character list",
    );
  } catch (error) {
    const audienceState = await cdp.evaluate(`
      (() => {
        const list = document.getElementById("moments-audience-list");
        return {
          listText: list?.innerText || "",
          inputCount: list?.querySelectorAll('input[type="checkbox"]').length,
          summary:
            document.getElementById("moments-audience-summary")?.textContent,
          error:
            document.getElementById("moments-form-error-message")?.textContent,
        };
      })()
    `);
    throw new Error(
      `${error.message}; audience state=${JSON.stringify(audienceState)}`,
    );
  }
}

async function sendReply(cdp, content) {
  await cdp.evaluate(`
    (() => {
      const input = document.querySelector('[data-moment-reply-input]');
      input.value = ${JSON.stringify(content)};
      input.dispatchEvent(new Event("input", { bubbles: true }));
      const submit = document.querySelector('[data-submit-moment-reply]');
      submit.click();
      submit.click();
    })()
  `);
}

function generatedCharacterMomentCardExpression() {
  return `[...document.querySelectorAll(
    '.moment-card[data-author-type="character"]'
  )].find((card) =>
    card.querySelector(".moment-author-copy strong")?.textContent ===
      "Reply Test Role" &&
    card.querySelector(".moment-content")?.textContent ===
      ${JSON.stringify(GENERATED_CHARACTER_MOMENT)}
  )`;
}

async function openGeneratedCharacterMomentReplyComposer(cdp) {
  await cdp.evaluate(`
    (() => {
      const card = ${generatedCharacterMomentCardExpression()};
      if (!card?.querySelector("[data-moment-reply-input]")) {
        card?.querySelector("[data-moment-reply-toggle]")?.click();
      }
    })()
  `);
  await waitForValue(
    cdp,
    `Boolean(
      ${generatedCharacterMomentCardExpression()}?.querySelector(
        "[data-moment-reply-input]"
      )
    )`,
    "character Moment reply composer",
  );
}

async function sendGeneratedCharacterMomentReply(cdp, content) {
  await cdp.evaluate(`
    (() => {
      const card = ${generatedCharacterMomentCardExpression()};
      const input = card?.querySelector("[data-moment-reply-input]");
      const submit = card?.querySelector("[data-submit-moment-reply]");
      if (!input || !submit) {
        throw new Error("Character Moment reply composer is unavailable.");
      }
      input.value = ${JSON.stringify(content)};
      input.dispatchEvent(new Event("input", { bubbles: true }));
      submit.click();
      submit.click();
    })()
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

async function waitForProcessExit(processHandle, timeoutMs = 5000) {
  if (!processHandle || processHandle.exitCode !== null) return;

  await new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      processHandle.removeListener("exit", finish);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    processHandle.once("exit", finish);
    if (!processHandle.killed) processHandle.kill();
  });
}

async function removeDirectoryWithRetry(directory, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await fs.promises.rm(directory, { recursive: true, force: true });
      return;
    } catch (error) {
      if (!["EBUSY", "EPERM", "ENOTEMPTY"].includes(error.code)) throw error;
      await sleep(100);
    }
  }
  console.warn(`Temporary Chrome profile could not be removed: ${directory}`);
}

async function run() {
  const staticServer = createStaticServer();
  const serverPort = await listen(staticServer);
  const profileDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "pocketlab-moments-replies-"),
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
          (entry) =>
            entry.type === "page" && entry.webSocketDebuggerUrl,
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
    await setViewport(cdp, 390, 844, true);

    const url = `http://127.0.0.1:${serverPort}/`;
    await cdp.send("Page.navigate", { url });
    await waitForValue(
      cdp,
      `Boolean(
        window.PocketLabStorage &&
        window.PocketLabMomentsReplyUI &&
        window.PocketLabMomentsThreadService &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")
      )`,
      "phone initialization",
      30000,
    );

    const seeded = await cdp.evaluate(`
      (async () => {
        await window.PocketLabStorage.open();
        await window.PocketLabStorage.saveCharacter({
          id: ${JSON.stringify(CHARACTER_ID)},
          name: "Reply Test Role",
          persona: "Browser regression role.",
          avatarId: "",
          chatBackgroundImageId: "",
          worldBookId: "",
          selfProfileId: "",
          maxConsecutiveMessages: 1,
          isBlocked: false
        });
        const avatarBytes = Uint8Array.from(
          atob(${JSON.stringify(SELF_AVATAR_PNG_BASE64)}),
          (character) => character.charCodeAt(0)
        );
        await window.PocketLabStorage.saveImage(
          new Blob([avatarBytes], { type: "image/png" }),
          {
            id: ${JSON.stringify(SELF_AVATAR_ID)},
            mimeType: "image/png",
            createdAt: 900,
            updatedAt: 900
          }
        );
        await window.PocketLabStorage.saveAppData("self-profiles.v1", {
          profiles: [{
            id: ${JSON.stringify(SELF_PROFILE_ID)},
            avatarId: ${JSON.stringify(SELF_AVATAR_ID)},
            name: "Avatar Test User",
            persona: "Browser regression self profile.",
            createdAt: 900,
            updatedAt: 900
          }],
          activeProfileId: ${JSON.stringify(SELF_PROFILE_ID)}
        });
        await window.PocketLabStorage.saveAppData("moments.v1", {
          version: 5,
          moments: [{
            id: ${JSON.stringify(MOMENT_ID)},
            content: "A Moment with a character comment.",
            imageIds: [],
            createdAt: 1000,
            updatedAt: 1000,
            interactions: [{
              characterId: ${JSON.stringify(CHARACTER_ID)},
              characterName: "Reply Test Role",
              liked: true,
              comment: "I saw your Moment.",
              status: "sent",
              error: null,
              createdAt: 1100,
              updatedAt: 1100,
              replies: []
            }]
          }]
        });
        return true;
      })()
    `);
    assert.equal(seeded, true, "Browser test data was not seeded.");

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `Boolean(
        window.PocketLabStorage &&
        window.PocketLabMomentsReplyUI &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")
      )`,
      "reload initialization",
      30000,
    );
    await waitForValue(
      cdp,
      `window.PocketLabSelfProfileApp?.getActiveProfile?.()?.avatarId === ${JSON.stringify(SELF_AVATAR_ID)}`,
      "self profile avatar",
    );
    await unlockApp(cdp);
    await openMoments(cdp);

    const initialStats = await cdp.evaluate(`
      (() => {
        const card = document.querySelector(
          '.moment-card[data-author-type="user"]'
        );
        const stats = card?.querySelector(".moment-stats");
        return {
          labels: stats
            ? [...stats.querySelectorAll("span:not(.moment-stats-separator)")]
                .map((entry) => entry.textContent)
            : [],
          hasInteractions: Boolean(
            card?.querySelector(".moment-interactions")
          )
        };
      })()
    `);
    assert.deepEqual(initialStats, {
      labels: ["1 条回复", "1 人点赞"],
      hasInteractions: true,
    });
    await waitForValue(
      cdp,
      `(() => {
        const card = [...document.querySelectorAll(".moment-card")].find(
          (entry) =>
            entry.querySelector(".moment-content")?.textContent ===
            "A Moment with a character comment."
        );
        const avatar = card?.querySelector(".moment-author-avatar");
        return Boolean(
          avatar?.classList.contains("has-image") &&
          avatar.style.backgroundImage.includes("blob:")
        );
      })()`,
      "legacy user avatar falls back to the active self profile",
    );

    const momentActions = await cdp.evaluate(`
      (() => {
        const group = document.querySelector(".moments-actions");
        const buttons = group
          ? [...group.querySelectorAll("button")].filter(
              (button) => getComputedStyle(button).display !== "none"
            )
          : [];
        return {
          visible:
            Boolean(group) &&
            !group.classList.contains("is-hidden") &&
            group.getBoundingClientRect().width > 0,
          buttonCount: buttons.length,
          sameRow:
            buttons.length === 2 &&
            Math.abs(
              buttons[0].getBoundingClientRect().top -
              buttons[1].getBoundingClientRect().top
            ) <= 1
        };
      })()
    `);
    assert.deepEqual(momentActions, {
      visible: true,
      buttonCount: 2,
      sameRow: true,
    });

    await openReplyComposer(cdp);
    await sendReply(cdp, FIRST_REPLY);
    await waitForValue(
      cdp,
      `[...document.querySelectorAll(".moment-comment-reply.is-user")].some(
        (row) => row.textContent.includes(${JSON.stringify(FIRST_REPLY)})
      )`,
      "first user reply saved",
    );
    await waitForValue(
      cdp,
      `Boolean(document.querySelector(".moment-thread-reply-pending"))`,
      "character reply pending state",
    );
    await waitForValue(
      cdp,
      `globalThis.__momentsChatRequestCount === 1`,
      "one model request for double click",
    );
    await waitForValue(
      cdp,
      `[...document.querySelectorAll(".moment-comment-reply.is-character")].some(
        (row) => row.textContent.includes(${JSON.stringify(FIRST_CHARACTER_REPLY)})
      )`,
      "first character reply",
    );
    assert.equal(
      await cdp.evaluate(
        `document.body.textContent.includes("<speech>") || document.body.textContent.includes("<thought>")`,
      ),
      false,
      "XML tags leaked into the Moments UI.",
    );

    await cdp.evaluate(`globalThis.__momentsChatShouldFail = true`);
    await openReplyComposer(cdp);
    await sendReply(cdp, SECOND_REPLY);
    await waitForValue(
      cdp,
      `[...document.querySelectorAll(".moment-comment-reply.is-user")].some(
        (row) => row.textContent.includes(${JSON.stringify(SECOND_REPLY)})
      )`,
      "second user reply saved",
    );
    await waitForValue(
      cdp,
      `Boolean(document.querySelector(".moment-thread-reply-failure"))`,
      "character reply failure",
    );
    const failure = await cdp.evaluate(`
      (() => {
        const box = document.querySelector(".moment-thread-reply-failure");
        return {
          text: box?.textContent || "",
          hasRetry: Boolean(box?.querySelector("[data-retry-moment-thread-reply]"))
        };
      })()
    `);
    assert.match(failure.text, /角色|回复|HTTP 503/iu);
    assert.match(failure.text, /下一步|API|网络|重试/iu);
    assert.equal(failure.hasRetry, true);
    assert.equal(
      await cdp.evaluate(`globalThis.__momentsChatRequestCount`),
      2,
      "The failed reply should produce exactly one request.",
    );

    await cdp.evaluate(`
      globalThis.__momentsChatShouldFail = false;
      document.querySelector("[data-retry-moment-thread-reply]").click();
    `);
    await waitForValue(
      cdp,
      `!document.querySelector(".moment-thread-reply-failure") &&
       [...document.querySelectorAll(".moment-comment-reply.is-character")].some(
         (row) => row.textContent.includes(${JSON.stringify(RETRY_CHARACTER_REPLY)})
       )`,
      "character reply after retry",
    );
    assert.equal(
      await cdp.evaluate(`globalThis.__momentsChatRequestCount`),
      3,
      "The retry should produce one additional request.",
    );

    const mobileLayout = await cdp.evaluate(`
      (() => {
        const panel = document.getElementById("conversation-moments-panel");
        const feed = document.getElementById("moments-feed");
        return {
          documentFits:
            document.documentElement.scrollWidth <= window.innerWidth + 1,
          panelFits:
            panel.scrollWidth <= panel.clientWidth + 1,
          feedFits:
            feed.getBoundingClientRect().width <= panel.clientWidth + 1
        };
      })()
    `);
    assert.deepEqual(mobileLayout, {
      documentFits: true,
      panelFits: true,
      feedFits: true,
    });

    const mobileScreenshot = await captureScreenshot(
      cdp,
      "moments-replies-mobile.png",
    );

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `Boolean(
        window.PocketLabStorage &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")
      )`,
      "refresh after replies",
      30000,
    );
    await unlockApp(cdp);
    await openMoments(cdp);
    await waitForValue(
      cdp,
      `document.querySelectorAll(".moment-comment-reply.is-user").length === 2 &&
       document.querySelectorAll(".moment-comment-reply.is-character").length === 2`,
      "persisted user and character replies after refresh",
    );
    assert.equal(
      await cdp.evaluate(
        `Boolean(document.querySelector(".moment-thread-reply-failure"))`,
      ),
      false,
      "A retried reply must not reappear as failed after refresh.",
    );
    const refreshedStats = await cdp.evaluate(`
      (() => {
        const stats = document.querySelector(
          '.moment-card[data-author-type="user"] .moment-stats'
        );
        return stats
          ? [...stats.querySelectorAll("span:not(.moment-stats-separator)")]
              .map((entry) => entry.textContent)
          : [];
      })()
    `);
    assert.deepEqual(refreshedStats, ["5 条回复", "1 人点赞"]);

    const persisted = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getAppData("moments.v1");
        const data = record?.data || {};
        const interaction =
          data.moments?.[0]?.interactions?.[0] || {};
        return {
          version: data.version,
          modelVersion: window.PocketLabMomentsModel.VERSION,
          replies: (interaction.replies || []).map((reply) => ({
            author: reply.author,
            content: reply.content,
            status: reply.status,
            replyToId: reply.replyToId
          }))
        };
      })()
    `);
    assert.equal(persisted.version, persisted.modelVersion);
    assert.equal(persisted.replies.length, 4);
    assert.deepEqual(
      persisted.replies
        .filter((reply) => reply.author === "user")
        .map((reply) => reply.content),
      [FIRST_REPLY, SECOND_REPLY],
    );
    assert.deepEqual(
      persisted.replies
        .filter((reply) => reply.author === "character")
        .map((reply) => reply.status),
      ["sent", "sent"],
    );
    assert.ok(
      persisted.replies.every(
        (reply) =>
          reply.author !== "character" ||
          persisted.replies.some(
            (userReply) =>
              userReply.author === "user" &&
              userReply.content &&
              userReply.status === "sent" &&
              reply.replyToId,
          ),
      ),
      "Character replies must keep their user reply reference.",
    );

    const refreshingUi = await cdp.evaluate(`
      (() => {
        const button = document.getElementById("refresh-character-moments");
        button.click();
        return {
          busy: button.getAttribute("aria-busy"),
          hasNotice: Boolean(
            document.querySelector(".moments-generation-notice")
          )
        };
      })()
    `);
    assert.equal(refreshingUi.busy, "true");
    assert.equal(refreshingUi.hasNotice, false);
    await waitForValue(
      cdp,
      `document.getElementById("refresh-character-moments")
        .getAttribute("aria-busy") === "false"`,
      "character Moments generation completion",
    );
    await waitForValue(
      cdp,
      `Boolean(${generatedCharacterMomentCardExpression()})`,
      "generated character Moment card",
    );
    const generationNoticeCount = await cdp.evaluate(
      `document.querySelectorAll(".moments-generation-notice").length`,
    );
    assert.equal(generationNoticeCount, 0);
    const generatedMoment = await cdp.evaluate(`
      (() => {
        const card = ${generatedCharacterMomentCardExpression()};
        return {
          authorName:
            card?.querySelector(".moment-author-copy strong")?.textContent || "",
          content:
            card?.querySelector(".moment-content")?.textContent || "",
          hasReplyControls: Boolean(
            card?.querySelector("[data-moment-reply-toggle]")
          ),
          hasStats: Boolean(card?.querySelector(".moment-stats")),
          hasInteractions: Boolean(card?.querySelector(".moment-interactions"))
        };
      })()
    `);
    assert.deepEqual(generatedMoment, {
      authorName: "Reply Test Role",
      content: GENERATED_CHARACTER_MOMENT,
      hasReplyControls: true,
      hasStats: false,
      hasInteractions: false,
    });
    const generatedPersisted = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getAppData("moments.v1");
        const data = record?.data || {};
        const moment = (data.moments || []).find(
          (entry) =>
            entry.authorType === "character" &&
            entry.authorId === ${JSON.stringify(CHARACTER_ID)}
        );
        return {
          version: data.version,
          modelVersion: window.PocketLabMomentsModel.VERSION,
          authorName: moment?.authorName || "",
          content: moment?.content || "",
          interactionCount: moment?.interactions?.length || 0
        };
      })()
    `);
    assert.deepEqual(generatedPersisted, {
      version: 7,
      modelVersion: 7,
      authorName: "Reply Test Role",
      content: GENERATED_CHARACTER_MOMENT,
      interactionCount: 1,
    });

    const characterMomentRequestStart = await cdp.evaluate(
      `globalThis.__momentsChatRequestCount`,
    );
    await openGeneratedCharacterMomentReplyComposer(cdp);
    await sendGeneratedCharacterMomentReply(
      cdp,
      CHARACTER_MOMENT_USER_REPLY,
    );
    await waitForValue(
      cdp,
      `[...(
        ${generatedCharacterMomentCardExpression()}?.querySelectorAll(
          ".moment-comment-reply.is-user"
        ) || []
      )].some((row) =>
        row.textContent.includes(${JSON.stringify(CHARACTER_MOMENT_USER_REPLY)})
      )`,
      "saved reply under character Moment",
    );
    await waitForValue(
      cdp,
      `Boolean(
        ${generatedCharacterMomentCardExpression()}?.querySelector(
          ".moment-thread-reply-pending"
        )
      )`,
      "character Moment author pending state",
    );
    await waitForValue(
      cdp,
      `globalThis.__momentsChatRequestCount === ${
        characterMomentRequestStart + 1
      }`,
      "one request for character Moment reply",
    );
    await waitForValue(
      cdp,
      `[...(
        ${generatedCharacterMomentCardExpression()}?.querySelectorAll(
          ".moment-comment-reply.is-character"
        ) || []
      )].some((row) =>
        row.textContent.includes(${JSON.stringify(CHARACTER_MOMENT_AUTHOR_REPLY)})
      )`,
      "character Moment author reply",
    );
    const characterMomentPrompt = await cdp.evaluate(`
      globalThis.__momentsChatRequests.at(-1)?.messages?.at(-1)?.content || ""
    `);
    assert.match(characterMomentPrompt, /这是你发布的一条朋友圈/u);
    assert.match(characterMomentPrompt, /朋友圈正文/u);
    assert.match(
      characterMomentPrompt,
      new RegExp(CHARACTER_MOMENT_USER_REPLY, "u"),
    );
    assert.doesNotMatch(characterMomentPrompt, /你在评论区的原评论/u);

    await cdp.evaluate(`globalThis.__momentsChatShouldFail = true`);
    await openGeneratedCharacterMomentReplyComposer(cdp);
    await sendGeneratedCharacterMomentReply(
      cdp,
      CHARACTER_MOMENT_FAILED_USER_REPLY,
    );
    await waitForValue(
      cdp,
      `[...(
        ${generatedCharacterMomentCardExpression()}?.querySelectorAll(
          ".moment-comment-reply.is-user"
        ) || []
      )].some((row) =>
        row.textContent.includes(
          ${JSON.stringify(CHARACTER_MOMENT_FAILED_USER_REPLY)}
        )
      )`,
      "character Moment failed reply retained",
    );
    await waitForValue(
      cdp,
      `Boolean(
        ${generatedCharacterMomentCardExpression()}?.querySelector(
          ".moment-thread-reply-failure [data-retry-moment-thread-reply]"
        )
      )`,
      "character Moment author reply failure",
    );
    assert.equal(
      await cdp.evaluate(`globalThis.__momentsChatRequestCount`),
      characterMomentRequestStart + 2,
      "A failed character Moment author reply should issue one request.",
    );

    await cdp.evaluate(`
      (() => {
        globalThis.__momentsChatShouldFail = false;
        ${generatedCharacterMomentCardExpression()}?.querySelector(
          "[data-retry-moment-thread-reply]"
        )?.click();
      })()
    `);
    await waitForValue(
      cdp,
      `!${generatedCharacterMomentCardExpression()}?.querySelector(
        ".moment-thread-reply-failure"
      ) && [...(
        ${generatedCharacterMomentCardExpression()}?.querySelectorAll(
          ".moment-comment-reply.is-character"
        ) || []
      )].some((row) =>
        row.textContent.includes(${JSON.stringify(CHARACTER_MOMENT_RETRY_REPLY)})
      )`,
      "character Moment author reply after retry",
    );
    assert.equal(
      await cdp.evaluate(`globalThis.__momentsChatRequestCount`),
      characterMomentRequestStart + 3,
      "The character Moment retry should issue one request.",
    );

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `Boolean(
        window.PocketLabStorage &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")
      )`,
      "refresh after character Moment generation",
      30000,
    );
    await unlockApp(cdp);
    await openMoments(cdp);
    await waitForValue(
      cdp,
      `Boolean(${generatedCharacterMomentCardExpression()})`,
      "persisted generated character Moment",
    );
    await waitForValue(
      cdp,
      `[...(
        ${generatedCharacterMomentCardExpression()}?.querySelectorAll(
          ".moment-comment-reply.is-user"
        ) || []
      )].length === 2 && [...(
        ${generatedCharacterMomentCardExpression()}?.querySelectorAll(
          ".moment-comment-reply.is-character"
        ) || []
      )].length === 2`,
      "persisted character Moment author thread",
    );
    assert.equal(
      await cdp.evaluate(
        `Boolean(
          ${generatedCharacterMomentCardExpression()}?.querySelector(
            ".moment-thread-reply-failure"
          )
        )`,
      ),
      false,
      "A retried character Moment reply must not reappear as failed.",
    );
    assert.deepEqual(
      await cdp.evaluate(`
        (() => {
          const card = ${generatedCharacterMomentCardExpression()};
          return {
            hasStats: Boolean(card?.querySelector(".moment-stats")),
            hasInteractions: Boolean(
              card?.querySelector(".moment-interactions")
            ),
            hasAuthorThread: Boolean(
              card?.querySelector(
                '.moment-character-thread [data-thread-type="character-moment"]'
              )
            )
          };
        })()
      `),
      {
        hasStats: false,
        hasInteractions: false,
        hasAuthorThread: true,
      },
    );
    assert.deepEqual(
      await cdp.evaluate(`
        (() => {
          const card = ${generatedCharacterMomentCardExpression()};
          const thread = card?.querySelector(".moment-character-thread");
          return {
            documentFits:
              document.documentElement.scrollWidth <= window.innerWidth + 1,
            cardFits: card ? card.scrollWidth <= card.clientWidth + 1 : false,
            threadFits:
              thread ? thread.scrollWidth <= thread.clientWidth + 1 : false
          };
        })()
      `),
      {
        documentFits: true,
        cardFits: true,
        threadFits: true,
      },
    );
    await sleep(1300);
    const generationScreenshot = await captureScreenshot(
      cdp,
      "moments-character-generation-mobile.png",
    );

    const audienceCharactersSeeded = await cdp.evaluate(`
      (async () => {
        await window.PocketLabStorage.open();
        const characters = ${JSON.stringify([
          {
            id: VISIBLE_AUDIENCE_CHARACTER_ID,
            name: "Visible Test Role",
            persona: "Only used to verify the selected audience.",
            avatarId: "",
            chatBackgroundImageId: "",
            worldBookId: "",
            selfProfileId: "",
            maxConsecutiveMessages: 1,
            isBlocked: false,
          },
          {
            id: HIDDEN_AUDIENCE_CHARACTER_ID,
            name: "Hidden Test Role",
            persona: "Only used to verify hidden audience behavior.",
            avatarId: "",
            chatBackgroundImageId: "",
            worldBookId: "",
            selfProfileId: "",
            maxConsecutiveMessages: 1,
            isBlocked: false,
          },
        ])};
        for (const character of characters) {
          await window.PocketLabStorage.saveCharacter(character);
        }
        return true;
      })()
    `);
    assert.equal(
      audienceCharactersSeeded,
      true,
      "Audience test characters were not seeded.",
    );

    await openPublishComposer(cdp);
    const audienceDefaults = await cdp.evaluate(`
      (() => {
        const list = document.getElementById("moments-audience-list");
        return {
          characterCount: list.querySelectorAll(
            'input[type="checkbox"]'
          ).length,
          checkedCount: list.querySelectorAll(
            'input[type="checkbox"]:checked'
          ).length,
          summary:
            document.getElementById("moments-audience-summary").textContent,
          fits:
            list.scrollWidth <= list.clientWidth + 1 &&
            document.documentElement.scrollWidth <= window.innerWidth + 1
        };
      })()
    `);
    assert.deepEqual(audienceDefaults, {
      characterCount: 4,
      checkedCount: 4,
      summary: "全部角色可见",
      fits: true,
    });
    const audienceScreenshot = await captureScreenshot(
      cdp,
      "moments-audience-mobile.png",
    );

    await cdp.evaluate(`
      document.getElementById("moments-audience-clear").click()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("moments-audience-summary")
        .textContent === "仅自己可见"`,
      "cleared audience selection",
    );
    await cdp.evaluate(`
      document.querySelector(
        '#moments-audience-list input[data-character-id="${VISIBLE_AUDIENCE_CHARACTER_ID}"]'
      ).click()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("moments-audience-summary")
        .textContent === "1 / 4 个角色可见"`,
      "partial audience selection",
    );

    const audienceRequestStart = await cdp.evaluate(
      `globalThis.__momentsChatRequestCount`,
    );
    await cdp.evaluate(`
      (() => {
        const textarea = document.getElementById("moments-content");
        textarea.value = ${JSON.stringify(AUDIENCE_MOMENT)};
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("submit-moment").click();
      })()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("moments-composer-modal")
        .getAttribute("aria-hidden") === "true"`,
      "audience Moment published",
    );
    await waitForValue(
      cdp,
      `globalThis.__momentsChatRequestCount === ${audienceRequestStart + 1}`,
      "one model request for the selected audience",
      20000,
    );
    await waitForValue(
      cdp,
      `(async () => {
        const record = await window.PocketLabStorage.getAppData("moments.v1");
        const moment = (record?.data?.moments || []).find(
          (entry) => entry.content === ${JSON.stringify(AUDIENCE_MOMENT)}
        );
        return Boolean(
          moment &&
          moment.interactions?.length === 1 &&
          moment.interactions.every(
            (interaction) => interaction.status !== "pending"
          )
        );
      })()`,
      "selected role interaction completion",
      20000,
    );
    const audiencePersisted = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getAppData("moments.v1");
        const moment = (record?.data?.moments || []).find(
          (entry) => entry.content === ${JSON.stringify(AUDIENCE_MOMENT)}
        );
        return {
          visibleCharacterIds: moment?.visibleCharacterIds || [],
          interactionCharacterIds:
            (moment?.interactions || []).map(
              (interaction) => interaction.characterId
            )
        };
      })()
    `);
    assert.deepEqual(audiencePersisted, {
      visibleCharacterIds: [VISIBLE_AUDIENCE_CHARACTER_ID],
      interactionCharacterIds: [VISIBLE_AUDIENCE_CHARACTER_ID],
    });

    const privateRequestStart = await cdp.evaluate(
      `globalThis.__momentsChatRequestCount`,
    );
    await openPublishComposer(cdp);
    await cdp.evaluate(`
      document.getElementById("moments-audience-clear").click()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("moments-audience-summary")
        .textContent === "仅自己可见"`,
      "private audience selection",
    );
    await cdp.evaluate(`
      (() => {
        const textarea = document.getElementById("moments-content");
        textarea.value = ${JSON.stringify(PRIVATE_AUDIENCE_MOMENT)};
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("submit-moment").click();
      })()
    `);
    await waitForValue(
      cdp,
      `document.getElementById("moments-composer-modal")
        .getAttribute("aria-hidden") === "true"`,
      "private Moment published",
    );
    const privatePersisted = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getAppData("moments.v1");
        const moment = (record?.data?.moments || []).find(
          (entry) =>
            entry.content === ${JSON.stringify(PRIVATE_AUDIENCE_MOMENT)}
        );
        return {
          visibleCharacterIds: moment?.visibleCharacterIds,
          interactionCount: moment?.interactions?.length ?? -1,
          authorAvatarId: moment?.authorAvatarId
        };
      })()
    `);
    assert.deepEqual(privatePersisted, {
      visibleCharacterIds: [],
      interactionCount: 0,
      authorAvatarId: SELF_AVATAR_ID,
    });
    await waitForValue(
      cdp,
      `(() => {
        const card = [...document.querySelectorAll(".moment-card")].find(
          (entry) =>
            entry.querySelector(".moment-content")?.textContent ===
            ${JSON.stringify(PRIVATE_AUDIENCE_MOMENT)}
        );
        const avatar = card?.querySelector(".moment-author-avatar");
        return Boolean(
          avatar?.classList.contains("has-image") &&
          avatar.style.backgroundImage.includes("blob:")
        );
      })()`,
      "published user avatar",
    );
    await sleep(700);
    assert.equal(
      await cdp.evaluate(`globalThis.__momentsChatRequestCount`),
      privateRequestStart,
      "A user-only Moment must not call the model.",
    );

    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `Boolean(
        window.PocketLabStorage &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")
      )`,
      "refresh after audience Moments",
      30000,
    );
    await unlockApp(cdp);
    await openMoments(cdp);
    await waitForValue(
      cdp,
      `[...document.querySelectorAll(".moment-content")].some(
        (node) => node.textContent === ${JSON.stringify(AUDIENCE_MOMENT)}
      ) && [...document.querySelectorAll(".moment-content")].some(
        (node) => node.textContent === ${JSON.stringify(PRIVATE_AUDIENCE_MOMENT)}
      )`,
      "persisted audience Moments after refresh",
    );
    const persistedAudience = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getAppData("moments.v1");
        const moments = record?.data?.moments || [];
        const selected = moments.find(
          (entry) => entry.content === ${JSON.stringify(AUDIENCE_MOMENT)}
        );
        const privateMoment = moments.find(
          (entry) =>
            entry.content === ${JSON.stringify(PRIVATE_AUDIENCE_MOMENT)}
        );
        return {
          selectedAudience: selected?.visibleCharacterIds || [],
          selectedInteractions:
            (selected?.interactions || []).map(
              (interaction) => interaction.characterId
            ),
          privateAudience: privateMoment?.visibleCharacterIds,
          privateInteractions: privateMoment?.interactions?.length ?? -1,
          privateAvatarId: privateMoment?.authorAvatarId
        };
      })()
    `);
    assert.deepEqual(persistedAudience, {
      selectedAudience: [VISIBLE_AUDIENCE_CHARACTER_ID],
      selectedInteractions: [VISIBLE_AUDIENCE_CHARACTER_ID],
      privateAudience: [],
      privateInteractions: 0,
      privateAvatarId: SELF_AVATAR_ID,
    });
    await waitForValue(
      cdp,
      `(() => {
        const card = [...document.querySelectorAll(".moment-card")].find(
          (entry) =>
            entry.querySelector(".moment-content")?.textContent ===
            ${JSON.stringify(PRIVATE_AUDIENCE_MOMENT)}
        );
        const avatar = card?.querySelector(".moment-author-avatar");
        return Boolean(
          avatar?.classList.contains("has-image") &&
          avatar.style.backgroundImage.includes("blob:")
        );
      })()`,
      "user avatar after refresh",
    );

    await openPublishComposer(cdp);
    assert.deepEqual(
      await cdp.evaluate(`
        (() => {
          const inputs = [
            ...document.querySelectorAll(
              '#moments-audience-list input[type="checkbox"]'
            )
          ];
          return {
            checkedCount: inputs.filter((input) => input.checked).length,
            summary:
              document.getElementById(
                "moments-audience-summary"
              ).textContent
          };
        })()
      `),
      {
        checkedCount: 4,
        summary: "全部角色可见",
      },
    );
    await cdp.evaluate(
      `document.getElementById("cancel-moments-composer").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("moments-composer-modal")
        .getAttribute("aria-hidden") === "true"`,
      "audience composer close",
    );

    await setViewport(cdp, 1280, 900, false);
    const desktopLayout = await cdp.evaluate(`
      (() => ({
        documentFits:
          document.documentElement.scrollWidth <= window.innerWidth + 1,
        replyCount:
          document.querySelectorAll(".moment-comment-reply").length,
        characterMomentCount:
          document.querySelectorAll(
            '.moment-card[data-author-type="character"]'
          ).length
      }))()
    `);
    assert.deepEqual(desktopLayout, {
      documentFits: true,
      replyCount: 8,
      characterMomentCount: 2,
    });
    const desktopScreenshot = await captureScreenshot(
      cdp,
      "moments-replies-desktop.png",
    );

    assert.deepEqual(
      cdp.errors,
      [],
      `Browser errors: ${cdp.errors.join(" | ")}`,
    );
    console.log(
      `Moments browser tests passed. Screenshots: ${mobileScreenshot}, ${generationScreenshot}, ${audienceScreenshot}, ${desktopScreenshot}`,
    );
  } finally {
    if (cdp) cdp.close();
    await waitForProcessExit(chromeProcess);
    await new Promise((resolve) => staticServer.close(resolve));
    await removeDirectoryWithRetry(profileDirectory);
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
