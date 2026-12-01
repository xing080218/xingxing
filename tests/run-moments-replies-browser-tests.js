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
        window.PocketLabMomentsApp &&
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
        await window.PocketLabStorage.saveAppData("moments.v1", {
          version: 3,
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
              updatedAt: 1100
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
    await unlockApp(cdp);
    await openMoments(cdp);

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
    await cdp.evaluate(`
      (() => {
        const input = document.querySelector('[data-moment-reply-input]');
        input.value = ${JSON.stringify(FIRST_REPLY)};
        input.dispatchEvent(new Event("input", { bubbles: true }));
        window.__originalMomentSave = window.PocketLabStorage.saveAppData;
        window.PocketLabStorage.saveAppData = async () => {
          const error = new Error("Simulated browser storage quota");
          error.name = "QuotaExceededError";
          throw error;
        };
        document.querySelector('[data-submit-moment-reply]').click();
      })()
    `);
    await waitForValue(
      cdp,
      `Boolean(document.querySelector(".moment-reply-error"))`,
      "reply save failure",
    );
    const failedDraft = await cdp.evaluate(`
      (() => {
        const input = document.querySelector('[data-moment-reply-input]');
        const submit = document.querySelector('[data-submit-moment-reply]');
        return {
          value: input?.value || "",
          submitEnabled: Boolean(submit && !submit.disabled),
          error: document.querySelector(".moment-reply-error")?.textContent || ""
        };
      })()
    `);
    assert.equal(failedDraft.value, FIRST_REPLY);
    assert.equal(failedDraft.submitEnabled, true);
    assert.match(failedDraft.error, /保存|存储|space|quota/iu);

    await cdp.evaluate(`
      window.PocketLabStorage.saveAppData = window.__originalMomentSave;
      document.querySelector('[data-submit-moment-reply]').click();
    `);
    await waitForValue(
      cdp,
      `[...document.querySelectorAll(".moment-comment-reply")].some(
        (row) => row.textContent.includes(${JSON.stringify(FIRST_REPLY)})
      )`,
      "first saved reply",
    );

    await cdp.evaluate(
      `document.querySelector(
        '[data-moment-id="${MOMENT_ID}"] [data-moment-reply-toggle]'
      ).click()`,
    );
    await waitForValue(
      cdp,
      `Boolean(document.querySelector('[data-moment-reply-input]'))`,
      "second reply composer",
    );
    await cdp.evaluate(`
      (() => {
        const input = document.querySelector('[data-moment-reply-input]');
        input.value = ${JSON.stringify(SECOND_REPLY)};
        input.dispatchEvent(new Event("input", { bubbles: true }));
        const submit = document.querySelector('[data-submit-moment-reply]');
        submit.click();
        submit.click();
      })()
    `);
    await waitForValue(
      cdp,
      `[...document.querySelectorAll(".moment-comment-reply")].some(
        (row) => row.textContent.includes(${JSON.stringify(SECOND_REPLY)})
      )`,
      "second saved reply",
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
      `[...document.querySelectorAll(".moment-comment-reply")].length === 2`,
      "persisted replies after refresh",
    );

    const persisted = await cdp.evaluate(`
      (async () => {
        const record = await window.PocketLabStorage.getAppData("moments.v1");
        const data = record?.data || {};
        const interaction =
          data.moments?.[0]?.interactions?.[0] || {};
        return {
          version: data.version,
          replies: (interaction.replies || []).map((reply) => ({
            author: reply.author,
            content: reply.content
          }))
        };
      })()
    `);
    assert.equal(persisted.version, 4);
    assert.deepEqual(
      persisted.replies.map((reply) => reply.content),
      [FIRST_REPLY, SECOND_REPLY],
    );
    assert.ok(
      persisted.replies.every((reply) => reply.author === "user"),
    );

    await setViewport(cdp, 1280, 900, false);
    const desktopLayout = await cdp.evaluate(`
      (() => ({
        documentFits:
          document.documentElement.scrollWidth <= window.innerWidth + 1,
        replyCount:
          document.querySelectorAll(".moment-comment-reply").length
      }))()
    `);
    assert.deepEqual(desktopLayout, {
      documentFits: true,
      replyCount: 2,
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
      `Moments reply browser tests passed. Screenshots: ${mobileScreenshot}, ${desktopScreenshot}`,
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
