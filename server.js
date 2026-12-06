"use strict";

const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { handleChatStream } = require("./lib/chat-stream-handler");
const { handleModelListRequest } = require("./lib/model-list-handler");
const { handleProviderRequest } = require("./lib/vercel-provider");

const ROOT = __dirname;
const PROMPT_DIR = path.resolve(ROOT, "prompts");
const WORK_DIR = path.join(ROOT, "work");
const LOG_PATH = path.join(WORK_DIR, "server.log");
const SERVER_URL_PATH = path.join(WORK_DIR, "server-url.txt");
const PHONE_URLS_PATH = path.join(WORK_DIR, "phone-urls.txt");
const DEFAULT_PORT = 4176;
const BUILD = "20261203-02";

function parseArgs(argv) {
  const result = {
    port: DEFAULT_PORT,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    const next = argv[index + 1];
    if (current === "--port" && next) {
      result.port = Number(next);
      index += 1;
    }
  }

  if (!Number.isInteger(result.port) || result.port < 1 || result.port > 65535) {
    result.port = DEFAULT_PORT;
  }
  return result;
}

const options = parseArgs(process.argv.slice(2));

function ensureWorkDirectory() {
  fs.mkdirSync(WORK_DIR, { recursive: true });
}

function log(message) {
  ensureWorkDirectory();
  const line = `${new Date().toISOString()} ${message}\n`;
  try {
    fs.appendFileSync(LOG_PATH, line, "utf8");
  } catch {
  }
}

function writeTextFile(filePath, value) {
  ensureWorkDirectory();
  try {
    fs.writeFileSync(filePath, value, "utf8");
  } catch {
  }
}

function isPrivateIPv4(address) {
  const parts = String(address || "").split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) {
    return false;
  }
  return (
    parts[0] === 10 ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168)
  );
}

function getLanIPv4Addresses() {
  const all = [];
  const physical = [];
  const virtualPattern =
    /radmin|vpn|virtual|vethernet|hyper-v|docker|wsl|tap|tun|loopback|bluetooth/i;

  for (const [interfaceName, entries] of Object.entries(os.networkInterfaces())) {
    for (const entry of entries || []) {
      const family = entry.family === 4 || String(entry.family).toLowerCase() === "ipv4";
      if (
        !family ||
        entry.internal ||
        !isPrivateIPv4(entry.address) ||
        String(entry.address).startsWith("169.254.")
      ) {
        continue;
      }

      if (!all.includes(entry.address)) {
        all.push(entry.address);
      }
      if (!virtualPattern.test(interfaceName) && !physical.includes(entry.address)) {
        physical.push(entry.address);
      }
    }
  }

  return physical.length > 0 ? physical : all;
}

function writeConnectionFiles() {
  const localUrl = `http://127.0.0.1:${options.port}`;
  const phoneUrls = getLanIPv4Addresses().map(
    (address) => `http://${address}:${options.port}`,
  );
  writeTextFile(SERVER_URL_PATH, localUrl);
  writeTextFile(PHONE_URLS_PATH, phoneUrls.join(os.EOL));
  return phoneUrls;
}

function getLanUrls() {
  return getLanIPv4Addresses().map(
    (address) => `http://${address}:${options.port}`,
  );
}

function contentType(filePath) {
  switch (path.extname(filePath).toLowerCase()) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    case ".ttf":
      return "font/ttf";
    case ".woff2":
      return "font/woff2";
    case ".js":
      return "text/javascript; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".webmanifest":
      return "application/manifest+json; charset=utf-8";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".svg":
      return "image/svg+xml";
    case ".ico":
      return "image/x-icon";
    default:
      return "application/octet-stream";
  }
}

function securityHeaders() {
  return {
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: blob:; font-src 'self' data: blob: https: http:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  };
}

function sendJson(response, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  response.writeHead(statusCode, {
    ...securityHeaders(),
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    Connection: "close",
  });
  response.end(body);
}

function sendText(response, statusCode, text) {
  const body = Buffer.from(String(text), "utf8");
  response.writeHead(statusCode, {
    ...securityHeaders(),
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": body.length,
    Connection: "close",
  });
  response.end(body);
}

function getClientAddress(request) {
  const raw =
    request && request.socket && request.socket.remoteAddress
      ? String(request.socket.remoteAddress)
      : "unknown";
  return raw.startsWith("::ffff:") ? raw.slice(7) : raw;
}

function resolveStaticPath(requestUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl, "http://localhost").pathname);
  } catch {
    return null;
  }

  if (pathname === "/") {
    pathname = "/index.html";
  }

  const relative = pathname.replace(/^\/+/, "");
  const candidate = path.resolve(ROOT, relative);
  const rootWithSeparator = `${path.resolve(ROOT)}${path.sep}`;
  if (candidate !== path.resolve(ROOT) && !candidate.startsWith(rootWithSeparator)) {
    return null;
  }
  const protectedPromptPrefix = `${PROMPT_DIR}${path.sep}`.toLowerCase();
  const normalizedCandidate = candidate.toLowerCase();
  if (
    normalizedCandidate === PROMPT_DIR.toLowerCase() ||
    normalizedCandidate.startsWith(protectedPromptPrefix)
  ) {
    return null;
  }
  return candidate;
}

async function serveStatic(request, response, requestUrl) {
  const filePath = resolveStaticPath(requestUrl);
  if (!filePath) {
    sendText(response, 404, "Not found");
    return;
  }

  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    sendText(response, 404, "Not found");
    return;
  }

  if (!stat.isFile()) {
    sendText(response, 404, "Not found");
    return;
  }

  let body;
  try {
    body = await fs.promises.readFile(filePath);
  } catch {
    sendText(response, 500, "Could not read page");
    return;
  }

  const method = String(request.method || "GET").toUpperCase();
  const headers = {
    ...securityHeaders(),
    "Content-Type": contentType(filePath),
    "Content-Length": body.length,
    Connection: "close",
  };
  response.writeHead(200, headers);
  if (method === "HEAD") {
    response.end();
    return;
  }
  response.end(body);
}

function handleRequest(request, response) {
  const method = String(request.method || "GET").toUpperCase();
  const requestUrl = String(request.url || "/");
  const pathname = requestUrl.split("?")[0];
  const remote = request.socket && request.socket.remoteAddress
    ? `${request.socket.remoteAddress}:${request.socket.remotePort || 0}`
    : "unknown";

  if (method === "GET" && pathname === "/api/health") {
    log(`Health request: ${pathname} from ${remote}`);
    const lanUrls = getLanUrls();
    sendJson(response, 200, {
      ok: true,
      build: BUILD,
      serverTime: new Date().toISOString(),
      mode: "node-web-entry",
      port: options.port,
      clientAddress: getClientAddress(request),
      lanUrls,
      primaryPhoneUrl: lanUrls[0] || "",
    });
    return;
  }

  if (method === "GET" && pathname === "/favicon.ico") {
    response.writeHead(204, {
      ...securityHeaders(),
      "Content-Type": "image/x-icon",
      "Content-Length": 0,
    });
    response.end();
    return;
  }

  if (method === "POST" && pathname === "/api/chat-stream") {
    log(`Streaming chat request: ${pathname} from ${remote}`);
    handleChatStream(request, response).catch((error) => {
      log(
        `Streaming chat entry failed: ${pathname}, code ${error && error.code ? error.code : "unknown"}. Key and messages were not logged.`,
      );
      if (!response.headersSent) {
        sendJson(response, 500, {
          ok: false,
          error: {
            title: "流式聊天入口失败",
            message: error && error.message ? error.message : "本地流式接口没有完成请求。",
            nextStep: "重新启动本地服务后再试。",
            code: "LOCAL_CHAT_STREAM_FAILED",
          },
        });
      } else {
        response.destroy();
      }
    });
    return;
  }

  if (method === "POST" && pathname === "/api/models") {
    log(`Model list request: ${pathname} from ${remote}`);
    handleModelListRequest(request, response).catch((error) => {
      log(
        `Model list entry failed: ${pathname}, code ${error && error.code ? error.code : "unknown"}. Key was not logged.`,
      );
      if (!response.headersSent) {
        sendJson(response, 500, {
          ok: false,
          error: {
            title: "模型列表服务没有完成请求",
            message: "本地模型列表入口发生内部错误。",
            nextStep:
              "刷新页面后重试；若仍失败，请重启本地服务或继续手动填写模型名。",
            code: "LOCAL_MODEL_LIST_FAILED",
          },
        });
      } else {
        response.destroy();
      }
    });
    return;
  }

  const providerModeByPath = {
    "/api/test": "test",
    "/api/chat": "chat",
    "/api/memory": "memory",
    "/api/offline-heart": "offline-heart",
  };
  const providerMode = providerModeByPath[pathname];
  if (method === "POST" && providerMode) {
    log(`API request: ${pathname} from ${remote}`);
    handleProviderRequest(request, response, providerMode).catch((error) => {
      log(
        `API entry failed: ${pathname}, code ${error && error.code ? error.code : "unknown"}. Key and messages were not logged.`,
      );
      if (!response.headersSent) {
        sendJson(response, 500, {
          ok: false,
          error: {
            title: "本地接口没有完成请求",
            message: "网页入口读取或处理请求时发生错误。",
            nextStep: "重新启动本地服务后再试。",
            code: "LOCAL_PROVIDER_ENTRY_FAILED",
          },
        });
      } else {
        response.destroy();
      }
    });
    return;
  }

  if (method === "GET" || method === "HEAD") {
    if (pathname === "/") {
      log(`Bundled app request: GET / from ${remote}`);
    } else if (pathname !== "/api/health") {
      log(`Static request: GET ${pathname} from ${remote}`);
    }
    serveStatic(request, response, requestUrl).catch(() => {
      if (!response.headersSent) {
        sendText(response, 500, "Internal server error");
      } else {
        response.destroy();
      }
    });
    return;
  }

  if (method === "POST") {
    sendJson(response, 404, { ok: false, error: "Not found" });
    return;
  }

  sendText(response, 405, "Method not allowed");
}

const server = http.createServer(handleRequest);
server.on("error", (error) => {
  log(`Node web entry failed: ${error.code || error.message}`);
  process.exitCode = 1;
});
server.listen(options.port, "0.0.0.0", () => {
  const phoneUrls = writeConnectionFiles();
  log(`Node web entry started at http://127.0.0.1:${options.port}`);
  process.stdout.write(`PocketLab web entry: http://127.0.0.1:${options.port}\n`);
  for (const phoneUrl of phoneUrls) {
    process.stdout.write(`PocketLab phone entry: ${phoneUrl}\n`);
  }
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
process.on("uncaughtException", (error) => {
  log(`Node web entry error: ${error && error.message ? error.message : "unknown"}`);
});
