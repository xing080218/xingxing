"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_DIR = path.join(ROOT, "work", "floating-api-button");
const STORAGE_KEYS = {
  imageUrl: "pocket-lab-floating-api-image-url",
  scale: "pocket-lab-floating-api-scale",
  position: "pocket-lab-floating-api-position",
  color: "pocket-lab-floating-api-color",
};
const PROFILE_STORAGE_KEYS = {
  profiles: "pocket-lab-api-profiles",
  activeProfileId: "pocket-lab-active-api-profile-id",
};
const PLACEHOLDER_PROFILES = [
  {
    id: "profile-one",
    name: "测试配置一",
    provider: "openai",
    endpoint: "https://example.invalid/v1",
    apiKey: "placeholder-api-key-one",
    modelName: "placeholder-model-one",
  },
  {
    id: "profile-two",
    name: "测试配置二",
    provider: "gemini-oai",
    endpoint: "https://example.invalid/gemini/v1",
    apiKey: "placeholder-api-key-two",
    modelName: "placeholder-model-two",
  },
];
const RENAMED_PROFILE_NAME = "测试配置二 · 晚间聊天";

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
    `window.PocketLabFloatingApiButton &&
      window.PocketLabFloatingApiButtonStore &&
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
  await waitForValue(
    cdp,
    `document.getElementById("floating-api-button").getAttribute("aria-hidden") === "false"`,
    "floating API button",
  );
}

async function readButtonState(cdp) {
  return cdp.evaluate(`
    (() => {
      const button = document.getElementById("floating-api-button");
      const screen = document.getElementById("phone-screen");
      const image = button.querySelector(".floating-api-button-image");
      const defaultLayer = button.querySelector(".floating-api-button-default");
      const avatar = button.querySelector(".floating-api-button-default-avatar");
      const apiLabel = button.querySelector(".floating-api-button-default-label");
      const profileName = button.querySelector(".floating-api-button-profile-name");
      const previewButton = document.getElementById("floating-api-preview-button");
      const colorInput = document.getElementById("floating-api-color");
      const colorOutput = document.getElementById("floating-api-color-value");
      const colorReset = document.getElementById("floating-api-color-reset");
      const previewAvatar = previewButton.querySelector(
        ".floating-api-button-default-avatar",
      );
      const previewProfileName = document
        .getElementById("floating-api-preview-button")
        .querySelector(".floating-api-button-profile-name");
      const buttonRect = button.getBoundingClientRect();
      const defaultLayerRect = defaultLayer.getBoundingClientRect();
      const avatarRect = avatar.getBoundingClientRect();
      const apiLabelRect = apiLabel.getBoundingClientRect();
      const profileNameRect = profileName.getBoundingClientRect();
      const screenRect = screen.getBoundingClientRect();
      const style = getComputedStyle(button);
      const previewStyle = getComputedStyle(previewButton);
      const avatarStyle = getComputedStyle(avatar);
      const apiLabelStyle = getComputedStyle(apiLabel);
      const profileNameStyle = getComputedStyle(profileName);
      const avatarBorderRadius = avatarStyle.borderTopLeftRadius;
      const avatarCircleRadius = avatarBorderRadius.endsWith("%")
        ? avatarRect.width * Number.parseFloat(avatarBorderRadius) / 100
        : Number.parseFloat(avatarBorderRadius);
      const storage = {
        imageUrl: localStorage.getItem(${JSON.stringify(STORAGE_KEYS.imageUrl)}),
        scale: localStorage.getItem(${JSON.stringify(STORAGE_KEYS.scale)}),
        position: localStorage.getItem(${JSON.stringify(STORAGE_KEYS.position)}),
        color: localStorage.getItem(${JSON.stringify(STORAGE_KEYS.color)})
      };
      return {
        buttonRect: {
          left: buttonRect.left,
          top: buttonRect.top,
          right: buttonRect.right,
          bottom: buttonRect.bottom,
          width: buttonRect.width,
          height: buttonRect.height,
          centerX: buttonRect.left + buttonRect.width / 2,
          centerY: buttonRect.top + buttonRect.height / 2
        },
        screenRect: {
          left: screenRect.left,
          top: screenRect.top,
          right: screenRect.right,
          bottom: screenRect.bottom,
          width: screenRect.width,
          height: screenRect.height
        },
        hiddenClass: button.classList.contains("is-hidden"),
        hasImage: button.classList.contains("has-image"),
        imageHidden: image.hidden,
        defaultHidden: defaultLayer.hidden,
        avatarComplete: avatar.complete,
        avatarNaturalWidth: avatar.naturalWidth,
        avatarNaturalHeight: avatar.naturalHeight,
        previewAvatarComplete: previewAvatar.complete,
        previewAvatarNaturalWidth: previewAvatar.naturalWidth,
        avatarCircleRadius,
        avatarRect: {
          left: avatarRect.left,
          top: avatarRect.top,
          right: avatarRect.right,
          bottom: avatarRect.bottom,
          width: avatarRect.width,
          height: avatarRect.height
        },
        apiLabelText: apiLabel.textContent.trim(),
        apiLabelFontSize: Number.parseFloat(apiLabelStyle.fontSize),
        apiLabelRect: {
          left: apiLabelRect.left,
          top: apiLabelRect.top,
          right: apiLabelRect.right,
          bottom: apiLabelRect.bottom,
          width: apiLabelRect.width,
          height: apiLabelRect.height
        },
        profileName: profileName.textContent.trim(),
        previewProfileName: previewProfileName.textContent.trim(),
        profileLabelTitle: profileName.title,
        profileNameRect: {
          left: profileNameRect.left,
          top: profileNameRect.top,
          right: profileNameRect.right,
          bottom: profileNameRect.bottom,
          width: profileNameRect.width,
          height: profileNameRect.height
        },
        defaultLayerRect: {
          top: defaultLayerRect.top,
          bottom: defaultLayerRect.bottom,
          height: defaultLayerRect.height
        },
        profileNameFontSize: Number.parseFloat(profileNameStyle.fontSize),
        buttonFlexDirection: style.flexDirection,
        buttonDisplay: style.display,
        arrowCount: document.querySelectorAll(
          '#floating-api-button [data-icon="api-arrows"],' +
          '#floating-api-preview-button [data-icon="api-arrows"]'
        ).length,
        buttonLabel: button.getAttribute("aria-label"),
        buttonTitle: button.title,
        buttonText: button.textContent,
        ariaHidden: button.getAttribute("aria-hidden"),
        visibility: style.visibility,
        opacity: style.opacity,
        backgroundColor: style.backgroundColor,
        previewBackgroundColor: previewStyle.backgroundColor,
        colorControlValue: colorInput.value.toUpperCase(),
        colorOutput: colorOutput.textContent.trim(),
        colorResetDisabled: colorReset.disabled,
        colorVariable: button.style
          .getPropertyValue("--floating-api-custom-color")
          .trim()
          .toUpperCase(),
        previewColorVariable: previewButton.style
          .getPropertyValue("--floating-api-custom-color")
          .trim()
          .toUpperCase(),
        storage
      };
    })()
  `);
}

function assertInsidePhone(state, label) {
  const { buttonRect, screenRect } = state;
  assert.ok(
    buttonRect.left >= screenRect.left - 0.5,
    `${label}: button crosses left edge`,
  );
  assert.ok(
    buttonRect.right <= screenRect.right + 0.5,
    `${label}: button crosses right edge`,
  );
  assert.ok(
    buttonRect.top >= screenRect.top - 0.5,
    `${label}: button crosses top edge`,
  );
  assert.ok(
    buttonRect.bottom <= screenRect.bottom + 0.5,
    `${label}: button crosses bottom edge`,
  );
}

async function setImageUrl(cdp, imageUrl) {
  await cdp.evaluate(`
    (() => {
      const input = document.getElementById("floating-api-image-url");
      input.value = ${JSON.stringify(imageUrl)};
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    })()
  `);
}

async function setScale(cdp, percent) {
  await cdp.evaluate(`
    (() => {
      const input = document.getElementById("floating-api-scale");
      input.value = ${JSON.stringify(String(percent))};
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    })()
  `);
}

async function setColor(cdp, color) {
  await cdp.evaluate(`
    (() => {
      const input = document.getElementById("floating-api-color");
      input.value = ${JSON.stringify(color)};
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    })()
  `);
}

async function seedApiProfiles(cdp) {
  await cdp.evaluate(`
    (() => {
      localStorage.setItem(
        ${JSON.stringify(PROFILE_STORAGE_KEYS.profiles)},
        ${JSON.stringify(JSON.stringify(PLACEHOLDER_PROFILES))}
      );
      localStorage.setItem(
        ${JSON.stringify(PROFILE_STORAGE_KEYS.activeProfileId)},
        ${JSON.stringify(PLACEHOLDER_PROFILES[0].id)}
      );
      window.PocketLabFloatingApiButton.refreshProfileName();
    })()
  `);
}

async function clickAt(cdp, x, y) {
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x,
    y,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x,
    y,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await sleep(70);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x,
    y,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
}

async function longPressDrag(cdp, targetX, targetY) {
  const state = await readButtonState(cdp);
  const startX = state.buttonRect.centerX;
  const startY = state.buttonRect.centerY;
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: startX,
    y: startY,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: startX,
    y: startY,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await sleep(430);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: targetX,
    y: targetY,
    button: "left",
    buttons: 1,
  });
  await sleep(90);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: targetX,
    y: targetY,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await sleep(180);
}

async function run() {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const server = createStaticServer();
  const serverPort = await listen(server);
  const userDataDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "floating-api-button-browser-"),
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

    const lockedState = await readButtonState(cdp);
    assert.equal(lockedState.hiddenClass, true);
    assert.equal(lockedState.visibility, "hidden");
    assert.equal(lockedState.ariaHidden, "true");
    assertInsidePhone(lockedState, "locked initial layout");

    await unlockApp(cdp);
    let state = await readButtonState(cdp);
    assert.equal(state.hiddenClass, false);
    assert.equal(state.visibility, "visible");
    assert.equal(state.defaultHidden, false);
    assert.equal(state.imageHidden, true);
    assert.equal(state.storage.color, null);
    assert.equal(state.colorControlValue, "#101518");
    assert.equal(state.colorOutput, "#101518");
    assert.equal(state.colorResetDisabled, true);
    assert.equal(state.colorVariable, "#101518");
    assert.equal(state.previewColorVariable, "#101518");
    assert.equal(state.backgroundColor, "rgb(16, 21, 24)");
    assert.equal(state.previewBackgroundColor, "rgb(16, 21, 24)");
    assert.equal(state.profileName, "未选择 API 配置");
    assert.equal(state.previewProfileName, "未选择 API 配置");
    assert.ok(["grid", "inline-grid"].includes(state.buttonDisplay));
    assert.equal(state.arrowCount, 0, "API arrows must be removed");
    assert.equal(state.avatarComplete, true, "default avatar must load");
    assert.equal(state.previewAvatarComplete, true, "preview avatar must load");
    assert.ok(state.avatarNaturalWidth > 0);
    assert.ok(state.previewAvatarNaturalWidth > 0);
    assert.ok(
      Math.abs(state.avatarRect.width - state.avatarRect.height) <= 0.5,
      "default avatar must be square before circular clipping",
    );
    assert.ok(
      state.avatarCircleRadius >= state.avatarRect.width / 2 - 0.75,
      "default avatar must be circular",
    );
    assert.ok(
      state.avatarRect.right <= state.apiLabelRect.left + 0.5 &&
        state.avatarRect.right <= state.profileNameRect.left + 0.5,
      "default avatar must stay left of both text rows",
    );
    assert.ok(
      Math.abs(state.apiLabelRect.left - state.profileNameRect.left) <= 0.75,
      "API and profile name must share the same left edge",
    );
    assert.ok(
      state.apiLabelRect.bottom <= state.profileNameRect.top + 0.5,
      "profile name must appear below the API label",
    );
    assert.ok(
      state.profileNameFontSize <= 9.5,
      "profile name must remain visually smaller than the API label",
    );
    assert.ok(
      state.apiLabelFontSize > state.profileNameFontSize,
      "API label must remain larger than the profile name",
    );
    assert.equal(state.apiLabelText, "API");
    assert.ok(
      state.avatarRect.left >= state.buttonRect.left &&
        state.avatarRect.right <= state.buttonRect.right &&
        state.avatarRect.top >= state.buttonRect.top &&
        state.avatarRect.bottom <= state.buttonRect.bottom,
      "default avatar must remain inside the floating button",
    );
    assert.ok(state.buttonLabel.includes("当前 API 配置：未选择 API 配置"));
    assertInsidePhone(state, "unlocked default layout");
    const defaultScreenshot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
      clip: {
        x: Math.max(0, state.buttonRect.left - 18),
        y: Math.max(0, state.buttonRect.top - 18),
        width: state.buttonRect.width + 36,
        height: state.buttonRect.height + 36,
        scale: 3,
      },
    });
    fs.writeFileSync(
      path.join(ARTIFACT_DIR, "floating-api-default-button-mobile.png"),
      Buffer.from(defaultScreenshot.data, "base64"),
    );

    // A short click opens the saved API profile picker without leaving the
    // current page. A fresh browser profile starts with an empty state.
    await cdp.evaluate(
      `document.getElementById("floating-api-button").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "true" &&
        document.getElementById("floating-api-profile-picker").getAttribute("aria-hidden") === "false" &&
        document.getElementById("home-view").classList.contains("is-active") &&
        !document.getElementById("settings-view").classList.contains("is-active")`,
      "short click opens API profile picker",
    );
    let pickerState = await cdp.evaluate(`
      (() => {
        const picker = document.getElementById("floating-api-profile-picker");
        return {
          optionCount: picker.querySelectorAll(".floating-api-profile-option").length,
          emptyHidden: document.getElementById("floating-api-profile-empty").hidden,
          listHidden: document.getElementById("floating-api-profile-list").hidden,
          count: document.getElementById("floating-api-profile-count").textContent,
          manageLabel: document.getElementById("floating-api-profile-manage-label").textContent
        };
      })()
    `);
    assert.equal(pickerState.optionCount, 0);
    assert.equal(pickerState.emptyHidden, false);
    assert.equal(pickerState.listHidden, true);
    assert.equal(pickerState.count, "尚未保存配置");
    assert.equal(pickerState.manageLabel, "去添加 API 配置");
    assert.equal(
      await cdp.evaluate(
        `document.getElementById("floating-api-button").classList.contains("is-picker-open")`,
      ),
      true,
      "floating trigger must leave the picker content clear",
    );

    // The close button, backdrop, and Escape all dismiss the picker.
    await cdp.evaluate(
      `document.getElementById("floating-api-profile-close").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "false"`,
      "close button",
    );
    assert.equal(
      await cdp.evaluate(
        `!document.getElementById("floating-api-button").classList.contains("is-picker-open")`,
      ),
      true,
      "floating trigger restored after close",
    );
    await cdp.evaluate(
      `document.getElementById("floating-api-button").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "true"`,
      "picker reopened for backdrop",
    );
    await cdp.evaluate(
      `document.getElementById("floating-api-profile-backdrop").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "false"`,
      "backdrop close",
    );
    await cdp.evaluate(
      `document.getElementById("floating-api-button").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "true"`,
      "picker reopened for Escape",
    );
    await cdp.evaluate(`
      document.getElementById("floating-api-profile-picker").dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true
        })
      )
    `);
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "false"`,
      "Escape close",
    );

    await seedApiProfiles(cdp);
    await waitForValue(
      cdp,
      `document
        .querySelector("#floating-api-button .floating-api-button-profile-name")
        .textContent.trim() === "测试配置一" &&
        document
          .querySelector("#floating-api-preview-button .floating-api-button-profile-name")
          .textContent.trim() === "测试配置一"`,
      "active API profile name on floating button",
    );
    const seededProfileButtonText = await cdp.evaluate(
      `document.getElementById("floating-api-button").textContent`,
    );
    for (const profile of PLACEHOLDER_PROFILES) {
      assert.equal(
        seededProfileButtonText.includes(profile.apiKey),
        false,
        "floating button must not render API keys",
      );
    }
    await cdp.evaluate(
      `document.getElementById("floating-api-button").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "true" &&
        document.querySelectorAll(".floating-api-profile-option").length === 2`,
      "saved API profiles",
    );
    pickerState = await cdp.evaluate(`
      (() => {
        const picker = document.getElementById("floating-api-profile-picker");
        const options = [...picker.querySelectorAll(".floating-api-profile-option")];
        return {
          optionCount: options.length,
          names: options.map((option) =>
            option.querySelector(".floating-api-profile-name").textContent
          ),
          meta: options.map((option) =>
            option.querySelector(".floating-api-profile-meta").textContent
          ),
          activeIds: options
            .filter((option) => option.classList.contains("is-active"))
            .map((option) => option.dataset.profileId),
          checkedIds: options
            .filter((option) => option.getAttribute("aria-checked") === "true")
            .map((option) => option.dataset.profileId),
          text: picker.textContent,
          inputCount: picker.querySelectorAll("input, textarea").length,
          count: document.getElementById("floating-api-profile-count").textContent,
          manageLabel: document.getElementById("floating-api-profile-manage-label").textContent
        };
      })()
    `);
    assert.equal(pickerState.optionCount, 2);
    assert.deepEqual(pickerState.names, ["测试配置一", "测试配置二"]);
    assert.deepEqual(pickerState.meta, [
      "OpenAI · placeholder-model-one",
      "Gemini OAI · placeholder-model-two",
    ]);
    assert.deepEqual(pickerState.activeIds, ["profile-one"]);
    assert.deepEqual(pickerState.checkedIds, ["profile-one"]);
    assert.equal(pickerState.count, "2 个已保存档案");
    assert.equal(pickerState.manageLabel, "管理 API 配置");
    assert.equal(pickerState.inputCount, 0);
    for (const profile of PLACEHOLDER_PROFILES) {
      assert.equal(
        pickerState.text.includes(profile.apiKey),
        false,
        "picker must not render API keys",
      );
    }
    const pickerScreenshot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    fs.writeFileSync(
      path.join(ARTIFACT_DIR, "floating-api-profile-picker-mobile.png"),
      Buffer.from(pickerScreenshot.data, "base64"),
    );

    // Selecting a profile activates it immediately, syncs the API form,
    // closes the picker, and keeps the underlying home page in place.
    await cdp.evaluate(
      `document.querySelector('[data-profile-id="profile-two"]').click()`,
    );
    await waitForValue(
      cdp,
      `(() => {
        const activeId = localStorage.getItem(${JSON.stringify(PROFILE_STORAGE_KEYS.activeProfileId)});
        return activeId === "profile-two" &&
          document.getElementById("floating-api-profile-picker").dataset.open === "false" &&
          document.getElementById("home-view").classList.contains("is-active") &&
          !document.getElementById("settings-view").classList.contains("is-active") &&
          document.getElementById("api-profile-name").value === "测试配置二" &&
          document.getElementById("api-provider").value === "gemini-oai" &&
          document.getElementById("api-url").value === "https://example.invalid/gemini/v1" &&
          document.getElementById("api-key").value === "placeholder-api-key-two" &&
          document.getElementById("model-name").value === "placeholder-model-two" &&
          document
            .querySelector("#floating-api-button .floating-api-button-profile-name")
            .textContent.trim() === "测试配置二" &&
          document
            .querySelector("#floating-api-preview-button .floating-api-button-profile-name")
            .textContent.trim() === "测试配置二";
      })()`,
      "select second API profile",
    );
    const switchedButtonText = await cdp.evaluate(
      `document.getElementById("floating-api-button").textContent`,
    );
    for (const profile of PLACEHOLDER_PROFILES) {
      assert.equal(
        switchedButtonText.includes(profile.apiKey),
        false,
        "floating button must not expose API keys after switching",
      );
    }
    assert.equal(
      (
        await cdp.evaluate(
          `document.getElementById("toast").textContent`,
        )
      ).includes("请重新连接测试"),
      true,
      "profile switch must ask for a fresh connection test",
    );

    // The picker footer is the route to editing profiles.
    await cdp.evaluate(
      `document.getElementById("floating-api-button").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "true"`,
      "picker reopened for management",
    );
    await cdp.evaluate(
      `document.getElementById("floating-api-profile-manage").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "false" &&
        document.getElementById("settings-view").classList.contains("is-active") &&
        document.getElementById("settings-api-page").getAttribute("aria-hidden") === "false"`,
      "manage API settings",
    );
    await cdp.evaluate(`
      (() => {
        const nameInput = document.getElementById("api-profile-name");
        nameInput.value = ${JSON.stringify(RENAMED_PROFILE_NAME)};
        nameInput.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("save-api-profile").click();
      })()
    `);
    await waitForValue(
      cdp,
      `document
        .querySelector("#floating-api-button .floating-api-button-profile-name")
        .textContent.trim() === ${JSON.stringify(RENAMED_PROFILE_NAME)} &&
        document
          .querySelector("#floating-api-preview-button .floating-api-button-profile-name")
          .textContent.trim() === ${JSON.stringify(RENAMED_PROFILE_NAME)}`,
      "saved API profile name updates floating button",
    );

    await cdp.evaluate(
      `document.getElementById("settings-back").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("settings-title").textContent === "设置"`,
      "settings menu",
    );
    const menuState = await cdp.evaluate(`
      (() => {
        const sections = [...document.querySelectorAll("#settings-menu .settings-section")];
        return {
          count: sections.length,
          visible: sections.filter((section) => !section.hidden).length,
          ids: sections.map((section) => section.id)
        };
      })()
    `);
    assert.equal(menuState.count, 6);
    assert.equal(menuState.visible, 6);
    assert.ok(menuState.ids.includes("settings-floating-api-section"));

    await cdp.evaluate(
      `document.getElementById("settings-floating-api-section").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("settings-floating-api-page").getAttribute("aria-hidden") === "false"`,
      "floating API settings page",
    );

    // The default capsule accepts a custom color immediately. The same value
    // drives the settings preview and the global floating button.
    state = await readButtonState(cdp);
    assert.equal(state.colorControlValue, "#101518");
    assert.equal(state.colorOutput, "#101518");
    assert.equal(state.colorResetDisabled, true);
    assert.equal(state.storage.color, null);
    await setColor(cdp, "#8AB4C7");
    await waitForValue(
      cdp,
      `localStorage.getItem(${JSON.stringify(STORAGE_KEYS.color)}) === "#8AB4C7" &&
        document.getElementById("floating-api-color-value").textContent.trim() === "#8AB4C7" &&
        !document.getElementById("floating-api-color-reset").disabled &&
        document.getElementById("floating-api-button").style
          .getPropertyValue("--floating-api-custom-color").trim().toUpperCase() === "#8AB4C7" &&
        document.getElementById("floating-api-preview-button").style
          .getPropertyValue("--floating-api-custom-color").trim().toUpperCase() === "#8AB4C7"`,
      "custom floating button color",
    );
    state = await readButtonState(cdp);
    assert.equal(state.colorControlValue, "#8AB4C7");
    assert.equal(state.colorOutput, "#8AB4C7");
    assert.equal(state.colorResetDisabled, false);
    assert.equal(state.colorVariable, "#8AB4C7");
    assert.equal(state.previewColorVariable, "#8AB4C7");
    assert.equal(state.backgroundColor, "rgb(138, 180, 199)");
    assert.equal(state.previewBackgroundColor, "rgb(138, 180, 199)");
    const customColorScreenshot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
      clip: {
        x: Math.max(0, state.buttonRect.left - 18),
        y: Math.max(0, state.buttonRect.top - 18),
        width: state.buttonRect.width + 36,
        height: state.buttonRect.height + 36,
        scale: 3,
      },
    });
    fs.writeFileSync(
      path.join(ARTIFACT_DIR, "floating-api-custom-color-button-mobile.png"),
      Buffer.from(customColorScreenshot.data, "base64"),
    );

    // A valid transparent image replaces the default capsule in both preview
    // and the global floating button.
    const validImage = "/assets/icons/favicon-64.png";
    await setImageUrl(cdp, validImage);
    await waitForValue(
      cdp,
      `(() => {
        const globalButton = document.getElementById("floating-api-button");
        const preview = document.getElementById("floating-api-preview-button");
        return globalButton.classList.contains("has-image") &&
          preview.classList.contains("has-image") &&
          !globalButton.querySelector(".floating-api-button-image").hidden &&
          !preview.querySelector(".floating-api-button-image").hidden &&
          globalButton
            .querySelector(".floating-api-button-profile-name")
            .textContent.trim() === ${JSON.stringify(RENAMED_PROFILE_NAME)} &&
          preview
            .querySelector(".floating-api-button-profile-name")
            .textContent.trim() === ${JSON.stringify(RENAMED_PROFILE_NAME)} &&
          localStorage.getItem(${JSON.stringify(STORAGE_KEYS.imageUrl)}) === ${JSON.stringify(validImage)};
      })()`,
      "valid floating image",
    );
    state = await readButtonState(cdp);
    assert.equal(state.hasImage, true);
    assert.equal(state.backgroundColor, "rgba(0, 0, 0, 0)");
    assert.equal(state.previewBackgroundColor, "rgba(0, 0, 0, 0)");

    await setScale(cdp, 120);
    await waitForValue(
      cdp,
      `localStorage.getItem(${JSON.stringify(STORAGE_KEYS.scale)}) === "1.2" &&
        document.getElementById("floating-api-scale-value").textContent === "120%" &&
        document.getElementById("floating-api-button").style.getPropertyValue("--floating-api-scale") === "1.2"`,
      "persisted scale",
    );

    // Broken image URLs make both image layers disappear and restore the
    // default black API capsule instead of leaving an empty button.
    await setImageUrl(cdp, "/does-not-exist.png");
    await waitForValue(
      cdp,
      `(() => {
        const globalButton = document.getElementById("floating-api-button");
        const preview = document.getElementById("floating-api-preview-button");
        return !globalButton.classList.contains("has-image") &&
          !preview.classList.contains("has-image") &&
          globalButton.querySelector(".floating-api-button-image").hidden &&
          preview.querySelector(".floating-api-button-image").hidden &&
          !globalButton.querySelector(".floating-api-button-default").hidden &&
          !preview.querySelector(".floating-api-button-default").hidden &&
          localStorage.getItem(${JSON.stringify(STORAGE_KEYS.imageUrl)}) === "/does-not-exist.png" &&
          document.getElementById("floating-api-preview-feedback").classList.contains("is-error");
      })()`,
      "broken image fallback",
    );

    await setImageUrl(cdp, validImage);
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-button").classList.contains("has-image")`,
      "image restored after fallback",
    );

    // Return home and perform a real long-press drag. Releasing must persist
    // the position without accidentally opening API settings.
    await cdp.evaluate(
      `document.getElementById("settings-back").click()`,
    );
    await cdp.evaluate(
      `document.getElementById("settings-back").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("home-view").classList.contains("is-active")`,
      "home view before drag",
    );
    state = await readButtonState(cdp);
    const dragTargetX = state.screenRect.left + 65;
    const dragTargetY = state.screenRect.top + 125;
    await longPressDrag(cdp, dragTargetX, dragTargetY);
    await waitForValue(
      cdp,
      `(() => {
        const raw = localStorage.getItem(${JSON.stringify(STORAGE_KEYS.position)});
        if (!raw) return false;
        const position = JSON.parse(raw);
        return position.x < 0.5 && position.y < 0.3;
      })()`,
      "dragged position saved",
    );
    assert.equal(
      await cdp.evaluate(
        `document.getElementById("home-view").classList.contains("is-active") &&
          !document.getElementById("settings-view").classList.contains("is-active")`,
      ),
      true,
      "long-press drag must not open API settings",
    );
    state = await readButtonState(cdp);
    assertInsidePhone(state, "dragged position");

    // A fresh short press after dragging must still open the profile picker.
    await clickAt(cdp, state.buttonRect.centerX, state.buttonRect.centerY);
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "true" &&
        document.getElementById("home-view").classList.contains("is-active") &&
        !document.getElementById("settings-view").classList.contains("is-active")`,
      "profile picker after drag",
    );
    await cdp.evaluate(
      `document.getElementById("floating-api-profile-close").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "false"`,
      "close picker after drag",
    );

    // The button remains present when leaving settings for other app pages.
    await cdp.evaluate(
      `document.getElementById("open-chat-app").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("character-list-view").classList.contains("is-active")`,
      "character list",
    );
    state = await readButtonState(cdp);
    assert.equal(state.visibility, "visible");
    assertInsidePhone(state, "character list");
    await cdp.evaluate(
      `document.getElementById("character-list-back").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("home-view").classList.contains("is-active")`,
      "home after character list",
    );

    // Reload restores URL, scale, position, and the custom image.
    const beforeReload = await readButtonState(cdp);
    await cdp.evaluate(`window.__floatingApiReloadMarker = true`);
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitForValue(
      cdp,
      `!window.__floatingApiReloadMarker &&
        document.documentElement.dataset.pocketLabReady === "true" &&
        document.getElementById("bootstrap-status")?.classList.contains("is-hidden")`,
      "reload",
      30000,
    );
    await unlockApp(cdp);
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-button").classList.contains("has-image") &&
        localStorage.getItem(${JSON.stringify(STORAGE_KEYS.color)}) === "#8AB4C7" &&
        document.getElementById("floating-api-color-value").textContent.trim() === "#8AB4C7" &&
        document
          .querySelector("#floating-api-button .floating-api-button-profile-name")
          .textContent.trim() === ${JSON.stringify(RENAMED_PROFILE_NAME)}`,
      "image after reload",
    );
    const afterReload = await readButtonState(cdp);
    assert.equal(afterReload.profileName, RENAMED_PROFILE_NAME);
    assert.equal(afterReload.previewProfileName, RENAMED_PROFILE_NAME);
    assert.equal(afterReload.storage.imageUrl, validImage);
    assert.equal(afterReload.storage.scale, "1.2");
    assert.equal(afterReload.storage.color, "#8AB4C7");
    assert.equal(afterReload.colorControlValue, "#8AB4C7");
    assert.equal(afterReload.colorOutput, "#8AB4C7");
    assert.equal(afterReload.colorResetDisabled, false);
    assert.equal(afterReload.colorVariable, "#8AB4C7");
    assert.equal(afterReload.previewColorVariable, "#8AB4C7");
    assert.equal(afterReload.backgroundColor, "rgba(0, 0, 0, 0)");
    assert.equal(afterReload.previewBackgroundColor, "rgba(0, 0, 0, 0)");
    assert.equal(afterReload.storage.position, beforeReload.storage.position);
    const beforeReloadX =
      (beforeReload.buttonRect.centerX - beforeReload.screenRect.left) /
      beforeReload.screenRect.width;
    const beforeReloadY =
      (beforeReload.buttonRect.centerY - beforeReload.screenRect.top) /
      beforeReload.screenRect.height;
    const afterReloadX =
      (afterReload.buttonRect.centerX - afterReload.screenRect.left) /
      afterReload.screenRect.width;
    const afterReloadY =
      (afterReload.buttonRect.centerY - afterReload.screenRect.top) /
      afterReload.screenRect.height;
    assert.ok(Math.abs(beforeReloadX - afterReloadX) < 0.03);
    assert.ok(Math.abs(beforeReloadY - afterReloadY) < 0.03);

    // Check settings controls after reload and take a mobile screenshot.
    await cdp.evaluate(
      `document.getElementById("floating-api-button").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("floating-api-profile-picker").dataset.open === "true"`,
      "profile picker after reload",
    );
    await cdp.evaluate(
      `document.getElementById("floating-api-profile-manage").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("settings-view").classList.contains("is-active") &&
        document.getElementById("settings-api-page").getAttribute("aria-hidden") === "false"`,
      "API settings after reload",
    );
    await cdp.evaluate(
      `document.getElementById("settings-back").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("settings-title").textContent === "设置"`,
      "settings menu after reload",
    );
    await cdp.evaluate(
      `document.getElementById("settings-floating-api-section").click()`,
    );
    await waitForValue(
      cdp,
      `document.getElementById("settings-floating-api-page").getAttribute("aria-hidden") === "false" &&
        document.getElementById("floating-api-image-url").value === ${JSON.stringify(validImage)} &&
        document.getElementById("floating-api-scale").value === "120" &&
        document.getElementById("floating-api-color").value.toUpperCase() === "#8AB4C7" &&
        document.getElementById("floating-api-color-value").textContent.trim() === "#8AB4C7" &&
        !document.getElementById("floating-api-color-reset").disabled`,
      "restored floating settings",
    );
    await cdp.evaluate(
      `document.getElementById("floating-api-color")
        .closest(".field")
        .scrollIntoView({ block: "center" })`,
    );
    await sleep(180);
    const screenshot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    fs.writeFileSync(
      path.join(ARTIFACT_DIR, "floating-api-settings-mobile.png"),
      Buffer.from(screenshot.data, "base64"),
    );

    // Reset clears the saved color. A custom image must remain transparent
    // while active, then the default capsule returns to its original color.
    await cdp.evaluate(
      `document.getElementById("floating-api-color-reset").click()`,
    );
    await waitForValue(
      cdp,
      `localStorage.getItem(${JSON.stringify(STORAGE_KEYS.color)}) === null &&
        document.getElementById("floating-api-color").value.toUpperCase() === "#101518" &&
        document.getElementById("floating-api-color-value").textContent.trim() === "#101518" &&
        document.getElementById("floating-api-color-reset").disabled &&
        document.getElementById("floating-api-button").style
          .getPropertyValue("--floating-api-custom-color").trim().toUpperCase() === "#101518" &&
        document.getElementById("floating-api-button").classList.contains("has-image") &&
        getComputedStyle(document.getElementById("floating-api-button")).backgroundColor === "rgba(0, 0, 0, 0)"`,
      "reset custom color while image is active",
    );
    await setImageUrl(cdp, "");
    await waitForValue(
      cdp,
      `!document.getElementById("floating-api-button").classList.contains("has-image") &&
        getComputedStyle(document.getElementById("floating-api-button")).backgroundColor === "rgb(16, 21, 24)" &&
        getComputedStyle(document.getElementById("floating-api-preview-button")).backgroundColor === "rgb(16, 21, 24)"`,
      "default capsule color after reset",
    );

    // The button stays fully inside the virtual phone at narrow mobile,
    // standard mobile, and desktop sizes.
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
      await waitForValue(
        cdp,
        `document.documentElement.scrollWidth <= window.innerWidth`,
        `${viewport.label} horizontal overflow`,
      );
      state = await readButtonState(cdp);
      assert.equal(state.visibility, "visible", viewport.label);
      assertInsidePhone(state, viewport.label);
    }

    const runtimeErrors = cdp.errors.filter(
      (message) =>
        !message.includes("Failed to load resource") &&
        !message.includes("favicon") &&
        !message.includes("does-not-exist.png"),
    );
    assert.deepEqual(runtimeErrors, []);

    console.log(
      JSON.stringify(
        {
          ok: true,
          screenshot: path.join(
            ARTIFACT_DIR,
            "floating-api-settings-mobile.png",
          ),
          defaultScreenshot: path.join(
            ARTIFACT_DIR,
            "floating-api-default-button-mobile.png",
          ),
          customColorScreenshot: path.join(
            ARTIFACT_DIR,
            "floating-api-custom-color-button-mobile.png",
          ),
          pickerScreenshot: path.join(
            ARTIFACT_DIR,
            "floating-api-profile-picker-mobile.png",
          ),
          checked: [
            "hidden on lock screen and visible after unlock",
            "short click opens saved API profile picker",
            "empty profile state",
            "picker opens above an unobstructed phone screen",
            "saved profile names, providers, models, and active state",
            "current API profile name displayed on the floating button and preview",
            "profile switch and saved rename update the floating name immediately",
            "API keys excluded from picker",
            "API keys excluded from floating button",
            "profile switch syncs the API form",
            "profile switch closes picker and preserves the current page",
            "manage API settings route",
            "close button, backdrop, and Escape dismissal",
            "six settings entries",
            "custom color updates the preview and global button immediately",
            "custom image remains transparent while color is saved",
            "custom color persists after reload and can be reset",
            "custom image preview and global image",
            "scale persistence",
            "broken image fallback",
            "long-press drag without accidental navigation",
            "position persistence after reload",
            "visible on other app pages",
            "narrow mobile, mobile, and desktop bounds",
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
