"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const model = require("../js/home-screen-model.js");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");

function readDefaultMemorySlot() {
  const layout = model.normalizeLayout(null);
  return layout.homeSlots.indexOf("memory");
}

function runTests() {
  assert.deepEqual(model.DEFAULT_HOME_ORDER.slice(-2), [
    "memory",
    "favorites",
  ]);
  assert.equal(readDefaultMemorySlot(), 4);

  assert.match(
    html,
    /id="open-memory-app"[\s\S]{0,220}data-home-app-id="memory"/,
  );
  assert.match(html, /aria-label="打开记忆总结"/);
  assert.match(
    app,
    /getElementById\("open-memory-app"\)[\s\S]{0,180}showView\("memory",\s*\{\s*roleId:\s*state\.activeCharacterId\s*\}\)/,
  );

  const legacyLayout = model.normalizeLayout({
    version: 4,
    homeSlots: [
      "guide",
      "chat",
      "sms",
      "world-books",
      "settings",
      "memory",
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    dockOrder: ["self-profile"],
  });
  assert.equal(
    legacyLayout.homeSlots[5],
    "memory",
    "Removing the guide app must not move an existing memory entry.",
  );
  assert.equal(legacyLayout.homeSlots[0], "favorites");
  assert.equal(legacyLayout.homeSlots.includes("guide"), false);

  console.log("Home-screen memory entry tests passed.");
}

runTests();
