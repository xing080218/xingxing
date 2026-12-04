"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(ROOT, "work", "api-profiles");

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
    `Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`,
  );
}

function buildInjectedScript() {
  return `
(() => {
  const nativeFetch = globalThis.fetch.bind(globalThis);
  localStorage.setItem("pocket-lab-lock-password-enabled", "false");
  globalThis.__apiProfileTestRequests = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input?.url || "";
    if (url.endsWith("/api/test")) {
      globalThis.__apiProfileTestRequests.push(JSON.parse(init.body || "{}"));
      return new Response(
        JSON.stringify({
          ok: true,
          reply: "placeholder connection reply",
          protocol: "chat-completions",
          endpoint: "https://placeholder.example/v1/chat/completions",
          provider: "OpenAI"
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      );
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

async function waitForAppReady(cdp) {
  await waitForValue(
    cdp,
    `window.PocketLabApiProfiles &&
      window.PocketLabApiProfilesUI &&
      window.PocketLabSettings &&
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

async function openApiSettings(cdp) {
  await cdp.evaluate(`document.getElementById("open-settings-app").click()`);
  await waitForValue(
    cdp,
    `document.getElementById("settings-view").classList.contains("is-active")`,
    "settings view",
  );
  await cdp.evaluate(
    `document.getElementById("settings-api-section").click()`,
  );
  await waitForValue(
    cdp,
    `document.getElementById("settings-api-page").getAttribute("aria-hidden") === "false" &&
      !document.getElementById("api-profile-select").disabled`,
    "API settings page",
  );
}

async function fillApiForm(cdp, profile) {
  await cdp.evaluate(`
    (() => {
      const values = ${JSON.stringify(profile)};
      const setValue = (id, value, eventName = "input") => {
        const control = document.getElementById(id);
        control.value = value;
        control.dispatchEvent(new Event(eventName, { bubbles: true }));
      };
      setValue("api-profile-name", values.name);
      setValue("api-provider", values.provider, "change");
      setValue("api-url", values.endpoint);
      setValue("api-key", values.apiKey);
      setValue("model-name", values.modelName);
    })()
  `);
}

async function clickAndWaitForProfileCount(cdp, buttonId, expectedCount) {
  await cdp.evaluate(`document.getElementById(${JSON.stringify(buttonId)}).click()`);
  await waitForValue(
    cdp,
    `window.PocketLabApiProfiles.getState().profiles.length === ${expectedCount} &&
      document.getElementById("api-profile-count").textContent.includes("${expectedCount}")`,
    `${expectedCount} saved profiles`,
  );
}

async function readBrowserState(cdp) {
  return cdp.evaluate(`
    (() => {
      const settings = window.PocketLabSettings.readApiSettings();
      const selectedProfileId = document.getElementById("api-profile-select").value;
      return {
        settings,
        store: window.PocketLabApiProfiles.getState(),
        form: {
          profileId: selectedProfileId,
          isDraft:
            selectedProfileId === window.PocketLabApiProfilesUI.draftProfileId,
          name: document.getElementById("api-profile-name").value,
          provider: document.getElementById("api-provider").value,
          endpoint: document.getElementById("api-url").value,
          apiKey: document.getElementById("api-key").value,
          modelName: document.getElementById("model-name").value
        },
        requestCount: globalThis.__apiProfileTestRequests.length
      };
    })()
  `);
}

function profileFixture({
  name,
  provider,
  endpoint,
  modelName,
  apiKey = "your-api-key",
}) {
  return { name, provider, endpoint, modelName, apiKey };
}

async function run() {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const server = createStaticServer();
  const serverPort = await listen(server);
  const userDataDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "api-profiles-browser-"),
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
      source: buildInjectedScript(),
    });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await setViewport(cdp, 390, 844, true);

    const url = `http://127.0.0.1:${serverPort}/`;
    await cdp.send("Page.navigate", { url });
    await waitForAppReady(cdp);
    await unlockApp(cdp);
    await openApiSettings(cdp);

    const first = profileFixture({
      name: "OpenAI 主力",
      provider: "openai",
      endpoint: "https://first.placeholder.example/v1",
      modelName: "placeholder-openai-model",
    });
    await fillApiForm(cdp, first);
    await clickAndWaitForProfileCount(cdp, "save-api-profile", 1);
    let snapshot = await readBrowserState(cdp);
    assert.equal(snapshot.store.profiles.length, 1);
    assert.equal(snapshot.settings.profileName, first.name);
    assert.equal(snapshot.settings.apiProvider, first.provider);
    assert.equal(snapshot.settings.endpoint, first.endpoint);
    assert.equal(snapshot.settings.apiKey, first.apiKey);
    assert.equal(snapshot.settings.modelName, first.modelName);
    const firstId = snapshot.settings.profileId;
    assert.ok(firstId);

    await cdp.evaluate(`document.getElementById("new-api-profile").click()`);
    await waitForValue(
      cdp,
      `document.getElementById("api-profile-select").value ===
        window.PocketLabApiProfilesUI.draftProfileId`,
      "new profile draft",
    );
    const second = profileFixture({
      name: "Gemini 满血",
      provider: "gemini-oai",
      endpoint: "https://second.placeholder.example/v1",
      modelName: "placeholder-gemini-model",
    });
    await fillApiForm(cdp, second);
    await clickAndWaitForProfileCount(cdp, "save-api-profile", 2);
    snapshot = await readBrowserState(cdp);
    const secondId = snapshot.settings.profileId;
    assert.notEqual(secondId, firstId);
    assert.equal(snapshot.settings.profileName, second.name);

    await cdp.evaluate(`
      (() => {
        const select = document.getElementById("api-profile-select");
        select.value = ${JSON.stringify(firstId)};
        select.dispatchEvent(new Event("change", { bubbles: true }));
      })()
    `);
    await waitForValue(
      cdp,
      `window.PocketLabSettings.readApiSettings().profileId === ${JSON.stringify(firstId)} &&
        document.getElementById("api-profile-name").value === ${JSON.stringify(first.name)}`,
      "profile switch",
    );
    snapshot = await readBrowserState(cdp);
    assert.equal(snapshot.form.endpoint, first.endpoint);
    assert.equal(snapshot.form.apiKey, first.apiKey);
    assert.equal(snapshot.form.modelName, first.modelName);

    const editedFirst = profileFixture({
      name: "OpenAI 常用",
      provider: "openai",
      endpoint: "https://first-edited.placeholder.example/v1",
      modelName: "placeholder-openai-model-v2",
    });
    await fillApiForm(cdp, editedFirst);
    await cdp.evaluate(`document.getElementById("save-api-profile").click()`);
    await waitForValue(
      cdp,
      `window.PocketLabSettings.readApiSettings().profileName === ${JSON.stringify(editedFirst.name)}`,
      "profile edit",
    );
    snapshot = await readBrowserState(cdp);
    assert.equal(snapshot.settings.profileId, firstId);
    assert.equal(snapshot.store.profiles.length, 2);

    await cdp.evaluate(`document.getElementById("new-api-profile").click()`);
    const third = profileFixture({
      name: "Claude 备用",
      provider: "claude",
      endpoint: "https://third.placeholder.example/v1",
      modelName: "placeholder-claude-model",
    });
    await fillApiForm(cdp, third);
    await cdp.evaluate(`document.getElementById("api-form").requestSubmit()`);
    await waitForValue(
      cdp,
      `window.PocketLabApiProfiles.getState().profiles.length === 3 &&
        window.PocketLabSettings.readApiSettings().profileName === ${JSON.stringify(third.name)} &&
        !document.getElementById("test-connection").disabled`,
      "connection test auto-save",
      10000,
    );
    snapshot = await readBrowserState(cdp);
    const thirdId = snapshot.settings.profileId;
    assert.equal(snapshot.requestCount, 1);
    assert.equal(snapshot.form.isDraft, false);
    assert.equal(snapshot.settings.apiProvider, third.provider);
    assert.equal(snapshot.form.provider, third.provider);
    assert.equal(snapshot.settings.endpoint, third.endpoint);
    assert.equal(
      await cdp.evaluate(
        `document.getElementById("api-profile-feedback").classList.contains("is-hidden")`,
      ),
      true,
    );

    const mobileLayout = await cdp.evaluate(`
      (() => {
        const panel = document.querySelector(".api-profile-panel");
        const panelRect = panel.getBoundingClientRect();
        const buttons = [...panel.querySelectorAll(".api-profile-button")];
        return {
          viewportWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          panelRight: panelRect.right,
          panelLeft: panelRect.left,
          buttonHeights: buttons.map((button) => button.getBoundingClientRect().height),
          buttonCount: buttons.length
        };
      })()
    `);
    assert.equal(mobileLayout.buttonCount, 3);
    assert.ok(mobileLayout.documentWidth <= mobileLayout.viewportWidth);
    assert.ok(mobileLayout.panelLeft >= 0);
    assert.ok(mobileLayout.panelRight <= mobileLayout.viewportWidth);
    assert.ok(mobileLayout.buttonHeights.every((height) => height >= 41.5));

    await setViewport(cdp, 1280, 900, false);
    const desktopLayout = await cdp.evaluate(`
      (() => {
        const panel = document.getElementById("api-profile-panel-title").closest(".api-profile-panel");
        const rect = panel.getBoundingClientRect();
        return {
          viewportWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          panelLeft: rect.left,
          panelRight: rect.right
        };
      })()
    `);
    assert.ok(desktopLayout.documentWidth <= desktopLayout.viewportWidth);
    assert.ok(desktopLayout.panelLeft >= 0);
    assert.ok(desktopLayout.panelRight <= desktopLayout.viewportWidth);
    await setViewport(cdp, 390, 844, true);

    await cdp.evaluate(
      `document.querySelector(".api-profile-panel").scrollIntoView({ block: "center" })`,
    );
    await sleep(180);
    const screenshot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    fs.writeFileSync(
      path.join(ARTIFACT_DIR, "api-profiles-mobile.png"),
      Buffer.from(screenshot.data, "base64"),
    );

    await cdp.evaluate(`window.__apiProfileReloadMarker = true`);
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `!window.__apiProfileReloadMarker &&
        document.documentElement.dataset.pocketLabReady === "true" &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
      "reload",
      30000,
    );
    await unlockApp(cdp);
    await openApiSettings(cdp);
    await waitForValue(
      cdp,
      `window.PocketLabSettings.readApiSettings().profileId === ${JSON.stringify(thirdId)} &&
        document.getElementById("api-profile-name").value === ${JSON.stringify(third.name)}`,
      "active profile after reload",
    );
    snapshot = await readBrowserState(cdp);
    assert.equal(snapshot.settings.endpoint, third.endpoint);
    assert.equal(snapshot.settings.apiKey, third.apiKey);
    assert.equal(snapshot.form.name, third.name);

    await cdp.evaluate(`window.confirm = () => true`);
    await cdp.evaluate(
      `document.getElementById("delete-api-profile").click()`,
    );
    await waitForValue(
      cdp,
      `window.PocketLabApiProfiles.getState().profiles.length === 2 &&
        window.PocketLabSettings.readApiSettings().profileId !== ${JSON.stringify(thirdId)}`,
      "delete active profile",
    );
    snapshot = await readBrowserState(cdp);
    const remainingAfterDelete = snapshot.store.profiles.map(
      (profile) => profile.id,
    );
    assert.deepEqual(
      new Set(remainingAfterDelete),
      new Set([firstId, secondId]),
    );

    await cdp.evaluate(
      `document.getElementById("delete-api-profile").click()`,
    );
    await waitForValue(
      cdp,
      `window.PocketLabApiProfiles.getState().profiles.length === 1`,
      "delete second profile",
    );
    await cdp.evaluate(
      `document.getElementById("delete-api-profile").click()`,
    );
    await waitForValue(
      cdp,
      `window.PocketLabApiProfiles.getState().profiles.length === 0 &&
        document.getElementById("api-profile-select").value ===
          window.PocketLabApiProfilesUI.draftProfileId &&
        document.getElementById("delete-api-profile").disabled`,
      "delete final profile",
    );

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
          screenshot: path.join(
            ARTIFACT_DIR,
            "api-profiles-mobile.png",
          ),
          checked: [
            "save two profiles",
            "switch updates form and active settings",
            "edit preserves profile id",
            "connection test auto-saves a draft",
            "reload restores active profile",
            "delete current and other profiles",
            "mobile and desktop overflow",
            "runtime errors",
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
