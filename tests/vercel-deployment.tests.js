"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const ignoreText = fs.readFileSync(path.join(root, ".vercelignore"), "utf8");
const config = JSON.parse(
  fs.readFileSync(path.join(root, "vercel.json"), "utf8"),
);
const notFound = require("../api/not-found");
const htmlHeaders =
  config.headers.find((entry) => entry.source === "/(.*).html")?.headers || [];
const contentSecurityPolicy = htmlHeaders.find(
  (header) => header.key === "Content-Security-Policy",
)?.value;

assert.doesNotMatch(
  ignoreText,
  /^prompts\/\s*$/m,
  "prompts/ must not be excluded from the Vercel deployment.",
);
assert.equal(
  config.functions["api/chat.js"].includeFiles,
  "prompts/**",
  "The chat function must include the external system prompt.",
);
assert.ok(
  fs.existsSync(path.join(root, "api/memory.js")),
  "The memory summary endpoint must be deployed.",
);
assert.equal(
  config.functions["api/memory.js"].maxDuration,
  60,
  "The memory summary endpoint must allow model requests up to 60 seconds.",
);
assert.ok(
  fs.existsSync(path.join(root, "api/offline-heart.js")),
  "The offline heart endpoint must be deployed.",
);
assert.ok(
  fs.existsSync(path.join(root, "api/models.js")),
  "The model list endpoint must be deployed.",
);
assert.equal(
  config.functions["api/models.js"].maxDuration,
  30,
  "The model list endpoint must allow provider requests up to 30 seconds.",
);
assert.equal(
  config.functions["api/offline-heart.js"].maxDuration,
  60,
  "The offline heart endpoint must allow model requests up to 60 seconds.",
);
assert.equal(
  config.functions["api/offline-heart.js"].includeFiles,
  "prompts/**",
  "The offline heart function must include the external system prompt.",
);
assert.ok(
  Array.isArray(config.redirects) &&
    config.redirects.some(
      (redirect) =>
        redirect.source === "/prompts/:path*" &&
        redirect.destination === "/api/not-found" &&
        redirect.permanent === false,
    ),
  "Prompt files must redirect before static-file serving to the explicit 404 function.",
);
assert.match(
  String(contentSecurityPolicy || ""),
  /font-src 'self' data: blob: https: http:/,
  "The deployed CSP must permit saved Base64 fonts and user-provided HTTP(S) font links.",
);

const headers = new Map();
let responseBody = "";
const response = {
  statusCode: 200,
  setHeader(name, value) {
    headers.set(name.toLowerCase(), value);
  },
  end(value) {
    responseBody = String(value || "");
  },
};

notFound({ method: "GET" }, response);
assert.equal(response.statusCode, 404);
assert.equal(headers.get("content-type"), "text/plain; charset=utf-8");
assert.equal(headers.get("cache-control"), "no-store, max-age=0");
assert.equal(responseBody, "Not found");

console.log("Vercel deployment tests passed.");
