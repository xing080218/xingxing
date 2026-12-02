"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "js", "appearance-store.js"),
  "utf8",
);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createHarness(initialData = null) {
  let storedData = initialData ? clone(initialData) : null;
  let lastAppId = "";
  const storage = {
    async getAppData(appId) {
      assert.equal(appId, "beautify.settings.v1");
      return storedData ? { data: clone(storedData) } : null;
    },
    async saveAppData(appId, data) {
      lastAppId = appId;
      storedData = clone(data);
    },
  };
  const context = {
    window: {
      PocketLabStorage: storage,
    },
  };
  vm.runInNewContext(source, context, {
    filename: "js/appearance-store.js",
  });
  return {
    api: context.window.PocketLabAppearance,
    getLastAppId() {
      return lastAppId;
    },
    getStoredData() {
      return storedData ? clone(storedData) : null;
    },
  };
}

async function runTests() {
  const defaults = {
    selfBackground: "#d6f1fc",
    selfText: "#244e63",
    characterBackground: "#fffdf8",
    characterText: "#262d31",
  };

  const legacyHarness = createHarness({
    backgrounds: {
      home: "beautify-home-wallpaper",
      lock: "",
      chat: "beautify-chat-wallpaper",
    },
    globalFontSize: 18,
    chatBubbleFontSize: 22,
  });
  const migrated = clone(await legacyHarness.api.load());
  assert.deepEqual(migrated.chatColors, defaults);
  assert.equal(migrated.globalFontSize, 18);
  assert.equal(migrated.chatBubbleFontSize, 22);

  const validHarness = createHarness();
  const valid = clone(
    validHarness.api.sanitize({
      chatColors: {
        selfBackground: "#AABBCC",
        selfText: "#123ABC",
        characterBackground: "#FEDCBA",
        characterText: "#102030",
      },
    }),
  );
  assert.deepEqual(valid.chatColors, {
    selfBackground: "#aabbcc",
    selfText: "#123abc",
    characterBackground: "#fedcba",
    characterText: "#102030",
  });

  const invalid = clone(
    validHarness.api.sanitize({
      chatColors: {
        selfBackground: "skyblue",
        selfText: "#12345G",
        characterBackground: null,
        characterText: "#ABCDEF",
      },
    }),
  );
  assert.deepEqual(invalid.chatColors, {
    selfBackground: defaults.selfBackground,
    selfText: defaults.selfText,
    characterBackground: defaults.characterBackground,
    characterText: "#abcdef",
  });

  const saveHarness = createHarness();
  const saved = clone(
    await saveHarness.api.save({
      ...valid,
      chatColors: {
        ...valid.chatColors,
        selfBackground: "#A1B2C3",
      },
    }),
  );
  assert.equal(saveHarness.getLastAppId(), "beautify.settings.v1");
  assert.equal(saved.chatColors.selfBackground, "#a1b2c3");
  assert.equal(
    saveHarness.getStoredData().chatColors.selfBackground,
    "#a1b2c3",
  );

  console.log("appearance store tests passed");
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
