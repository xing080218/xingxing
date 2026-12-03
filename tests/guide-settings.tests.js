"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const model = require("../js/home-screen-model.js");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");

function runTests() {
  assert.equal(model.DEFAULT_HOME_ORDER.includes("guide"), false);
  assert.doesNotMatch(html, /id="open-guide-app"/);
  assert.doesNotMatch(html, /data-home-app-id="guide"/);
  assert.match(
    html,
    /id="settings-guide-section"[\s\S]{0,150}aria-controls="guide-view"/,
  );
  assert.match(html, /id="guide-back"[\s\S]{0,120}aria-label="返回设置"/);
  assert.match(
    app,
    /elements\["settings-guide-section"\]\.addEventListener\("click",\s*\(\)\s*=>\s*showView\("guide"\)/,
  );
  assert.match(
    app,
    /elements\["guide-back"\]\.addEventListener\("click",\s*\(\)\s*=>\s*showView\("settings",\s*\{\s*settingsPage:\s*"menu"\s*\}\)/,
  );

  const migrated = model.normalizeLayout({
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

  assert.equal(migrated.homeSlots.includes("guide"), false);
  assert.equal(migrated.homeSlots[1], "chat");
  assert.equal(migrated.homeSlots[2], "sms");
  assert.equal(migrated.homeSlots[3], "world-books");
  assert.equal(migrated.homeSlots[4], "settings");
  assert.equal(migrated.homeSlots[5], "memory");

  console.log("Guide settings entry tests passed.");
}

runTests();
